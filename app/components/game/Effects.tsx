'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { effects } from '../../lib/effects';

const MAX_TRACERS = 64;
const MAX_IMPACTS = 80;

/** Bullet tracers, impact puffs and explosions, drawn from the mutable effects buffer. */
export default function Effects() {
  const lines = useRef<THREE.LineSegments>(null);
  const impacts = useRef<THREE.InstancedMesh>(null);
  const blast = useRef<THREE.Mesh>(null);
  const blastLight = useRef<THREE.PointLight>(null);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_TRACERS * 6), 3));
    g.setDrawRange(0, 0);
    return g;
  }, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const now = performance.now();
    effects.tracers = effects.tracers.filter(t => now - t.born < t.life);
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    effects.tracers.forEach((t, i) => {
      // Tracers travel: draw a short segment moving from muzzle to hit point.
      const k = Math.min(1, (now - t.born) / t.life);
      const head = t.from.clone().lerp(t.to, Math.min(1, k + 0.35));
      const tail = t.from.clone().lerp(t.to, k);
      pos.setXYZ(i * 2, tail.x, tail.y, tail.z);
      pos.setXYZ(i * 2 + 1, head.x, head.y, head.z);
    });
    pos.needsUpdate = true;
    geometry.setDrawRange(0, effects.tracers.length * 2);

    if (impacts.current) {
      effects.impacts = effects.impacts.filter(p => now - p.born < 2500);
      effects.impacts.forEach((p, i) => {
        const age = (now - p.born) / 2500;
        const s = p.player ? 0.12 * (1 - age) + 0.02 : 0.07;
        dummy.position.copy(p.pos);
        dummy.scale.setScalar(Math.max(0.001, s));
        dummy.updateMatrix();
        impacts.current!.setMatrixAt(i, dummy.matrix);
        impacts.current!.setColorAt(i, color.set(p.player ? '#b91c1c' : '#1f1f1f'));
      });
      impacts.current.count = effects.impacts.length;
      impacts.current.instanceMatrix.needsUpdate = true;
      if (impacts.current.instanceColor) impacts.current.instanceColor.needsUpdate = true;
    }

    const ex = effects.explosions[effects.explosions.length - 1];
    if (blast.current && blastLight.current) {
      const age = ex ? (now - ex.born) / 1400 : 1;
      if (ex && age < 1) {
        blast.current.visible = true;
        blast.current.position.copy(ex.pos);
        blast.current.scale.setScalar(1 + age * 13);
        (blast.current.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - age);
        blastLight.current.position.copy(ex.pos);
        blastLight.current.intensity = 60 * (1 - age);
      } else {
        blast.current.visible = false;
        blastLight.current.intensity = 0;
      }
    }
  });

  return (
    <group>
      <lineSegments ref={lines} geometry={geometry} frustumCulled={false}>
        <lineBasicMaterial color="#ffe08a" transparent opacity={0.85} />
      </lineSegments>
      <instancedMesh ref={impacts} args={[undefined, undefined, MAX_IMPACTS]} frustumCulled={false}>
        <sphereGeometry args={[1, 6, 4]} />
        <meshBasicMaterial />
      </instancedMesh>
      <mesh ref={blast} visible={false}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial color="#ffb347" transparent opacity={0.8} depthWrite={false} />
      </mesh>
      <pointLight ref={blastLight} color="#ff9a3c" distance={45} intensity={0} />
    </group>
  );
}
