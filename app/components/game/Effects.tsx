'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { effects } from '../../lib/effects';
import { bloodTexture, holeTexture, smokeTexture, sparkTexture } from './sprites';

const MAX_TRACERS = 64;
const MAX_DECALS = 140;
const MAX_SPRITES = 70;
const MAX_SPARKS = 220;

interface Puff { sprite: THREE.Sprite; born: number; life: number; grow: number; vel: THREE.Vector3; alpha: number; active: boolean }
interface Spark { pos: THREE.Vector3; vel: THREE.Vector3; born: number; life: number }

/**
 * Bullet tracers, dust/blood puffs, sparks, persistent bullet holes, explosions and muzzle
 * light — all pooled so nothing is allocated per frame.
 */
export default function Effects() {
  const lines = useRef<THREE.LineSegments>(null);
  const decals = useRef<THREE.InstancedMesh>(null);
  const sparkPoints = useRef<THREE.Points>(null);
  const flashLight = useRef<THREE.PointLight>(null);
  const blastLight = useRef<THREE.PointLight>(null);
  const puffGroup = useRef<THREE.Group>(null);

  const tracerGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_TRACERS * 6), 3));
    g.setDrawRange(0, 0);
    return g;
  }, []);
  const sparkGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3));
    g.setDrawRange(0, 0);
    return g;
  }, []);

  const state = useMemo(() => {
    const dust = new THREE.SpriteMaterial({ map: smokeTexture(), color: '#b9b2a6', transparent: true, depthWrite: false });
    const blood = new THREE.SpriteMaterial({ map: bloodTexture(), color: '#ffffff', transparent: true, depthWrite: false });
    const fire = new THREE.SpriteMaterial({ map: smokeTexture(), color: '#ff9a3c', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const smoke = new THREE.SpriteMaterial({ map: smokeTexture(), color: '#55524d', transparent: true, depthWrite: false });
    const puffs: Puff[] = [];
    for (let i = 0; i < MAX_SPRITES; i++) {
      const sprite = new THREE.Sprite(dust.clone());
      sprite.visible = false;
      puffs.push({ sprite, born: 0, life: 1, grow: 1, vel: new THREE.Vector3(), alpha: 1, active: false });
    }
    return { puffs, materials: { dust, blood, fire, smoke }, sparks: [] as Spark[], decalIndex: 0, decalCount: 0, nextPuff: 0 };
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  const spawnPuff = (pos: THREE.Vector3, mat: THREE.SpriteMaterial, life: number, size: number, grow: number, vel: THREE.Vector3, alpha: number, now: number) => {
    const p = state.puffs[state.nextPuff];
    state.nextPuff = (state.nextPuff + 1) % state.puffs.length;
    const m = p.sprite.material as THREE.SpriteMaterial;
    m.map = mat.map;
    m.color.copy(mat.color);
    m.blending = mat.blending;
    m.rotation = Math.random() * Math.PI * 2;
    p.sprite.position.copy(pos);
    p.sprite.scale.setScalar(size);
    p.sprite.visible = true;
    Object.assign(p, { born: now, life, grow, alpha, active: true });
    p.vel.copy(vel);
  };

  useFrame((_, dt) => {
    const now = performance.now();

    // Tracers: a short bright streak travelling from muzzle to impact.
    effects.tracers = effects.tracers.filter(t => now - t.born < t.life);
    const pos = tracerGeo.attributes.position as THREE.BufferAttribute;
    effects.tracers.forEach((t, i) => {
      const k = Math.min(1, (now - t.born) / t.life);
      const len = Math.min(1, 3 / Math.max(0.1, t.from.distanceTo(t.to)));
      const head = t.from.clone().lerp(t.to, Math.min(1, k + len));
      const tail = t.from.clone().lerp(t.to, k);
      pos.setXYZ(i * 2, tail.x, tail.y, tail.z);
      pos.setXYZ(i * 2 + 1, head.x, head.y, head.z);
    });
    pos.needsUpdate = true;
    tracerGeo.setDrawRange(0, effects.tracers.length * 2);

    // New impacts spawn puffs, sparks and decals.
    for (const imp of effects.impacts) {
      if (imp.handled) continue;
      imp.handled = true;
      const out = imp.pos.clone().addScaledVector(imp.normal, 0.03);
      if (imp.player) {
        spawnPuff(out, state.materials.blood, 450, 0.35, 0.8, new THREE.Vector3(0, 0.1, 0), 0.9, now);
      } else {
        spawnPuff(out, state.materials.dust, 900, 0.25, 1.4, imp.normal.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, 0.25, 0)), 0.7, now);
        for (let i = 0; i < 5 && state.sparks.length < MAX_SPARKS; i++) {
          const v = imp.normal.clone().multiplyScalar(2 + Math.random() * 3)
            .add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4));
          state.sparks.push({ pos: out.clone(), vel: v, born: now, life: 180 + Math.random() * 220 });
        }
        if (decals.current) {
          dummy.position.copy(imp.pos).addScaledVector(imp.normal, 0.006);
          dummy.lookAt(dummy.position.clone().add(imp.normal));
          dummy.rotateZ(Math.random() * Math.PI);
          dummy.scale.setScalar(0.07 + Math.random() * 0.04);
          dummy.updateMatrix();
          decals.current.setMatrixAt(state.decalIndex, dummy.matrix);
          state.decalIndex = (state.decalIndex + 1) % MAX_DECALS;
          state.decalCount = Math.min(MAX_DECALS, state.decalCount + 1);
          decals.current.count = state.decalCount;
          decals.current.instanceMatrix.needsUpdate = true;
        }
      }
    }
    effects.impacts = effects.impacts.filter(i => now - i.born < 1000);

    // Explosions: fireball, rising smoke and a bright flash.
    for (const ex of effects.explosions) {
      if (ex.handled) continue;
      ex.handled = true;
      for (let i = 0; i < 8; i++) {
        const off = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2);
        spawnPuff(ex.pos.clone().add(off), state.materials.fire, 700 + Math.random() * 300, 2.5 + Math.random() * 2, 3, off.clone().multiplyScalar(1.5), 1, now);
      }
      for (let i = 0; i < 12; i++) {
        const off = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3);
        spawnPuff(ex.pos.clone().add(off), state.materials.smoke, 3500 + Math.random() * 2000, 3 + Math.random() * 2, 2.5,
          new THREE.Vector3((Math.random() - 0.5) * 0.6, 1.2 + Math.random(), (Math.random() - 0.5) * 0.6), 0.85, now);
      }
    }
    const lastEx = effects.explosions[effects.explosions.length - 1];
    if (blastLight.current) {
      const age = lastEx ? (now - lastEx.born) / 1200 : 1;
      blastLight.current.intensity = age < 1 ? 400 * (1 - age) * (1 - age) : 0;
      if (lastEx) blastLight.current.position.copy(lastEx.pos).add(new THREE.Vector3(0, 1.5, 0));
    }

    for (const p of state.puffs) {
      if (!p.active) continue;
      const age = (now - p.born) / p.life;
      if (age >= 1) {
        p.active = false;
        p.sprite.visible = false;
        continue;
      }
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.multiplyScalar(1 + p.grow * dt);
      (p.sprite.material as THREE.SpriteMaterial).opacity = p.alpha * (1 - age) * Math.min(1, age * 8 + 0.3);
    }

    // Sparks
    state.sparks = state.sparks.filter(s => now - s.born < s.life);
    const sp = sparkGeo.attributes.position as THREE.BufferAttribute;
    state.sparks.forEach((s, i) => {
      s.vel.y -= 9.8 * dt;
      s.pos.addScaledVector(s.vel, dt);
      sp.setXYZ(i, s.pos.x, s.pos.y, s.pos.z);
    });
    sp.needsUpdate = true;
    sparkGeo.setDrawRange(0, state.sparks.length);

    // Muzzle light from the most recent shot anywhere in the world.
    const flash = effects.flashes[effects.flashes.length - 1];
    if (flashLight.current) {
      const age = flash ? now - flash.born : 1e9;
      flashLight.current.intensity = age < 60 ? 14 : 0;
      if (flash) flashLight.current.position.copy(flash.pos);
    }
  });

  return (
    <group>
      <lineSegments ref={lines} geometry={tracerGeo} frustumCulled={false}>
        <lineBasicMaterial color="#ffd89a" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </lineSegments>
      <instancedMesh ref={decals} args={[undefined, undefined, MAX_DECALS]} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial map={holeTexture()} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-4} roughness={1} />
      </instancedMesh>
      <points ref={sparkPoints} geometry={sparkGeo} frustumCulled={false}>
        <pointsMaterial map={sparkTexture()} size={0.06} color="#ffcf7a" transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </points>
      <group ref={puffGroup}>
        {state.puffs.map((p, i) => <primitive key={i} object={p.sprite} />)}
      </group>
      <pointLight ref={flashLight} color="#ffb060" distance={7} decay={2} intensity={0} />
      <pointLight ref={blastLight} color="#ff8a3a" distance={40} decay={2} intensity={0} />
    </group>
  );
}
