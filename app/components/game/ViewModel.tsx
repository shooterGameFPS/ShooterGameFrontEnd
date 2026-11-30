'use client';

import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { effects } from '../../lib/effects';
import { local } from '../../lib/local';
import { useGame, weaponDef } from '../../lib/store';
import { buildGun, gunMaterials, isTwoHanded } from './guns';
import { flashTexture } from './sprites';
import { viewmodel } from './viewmodelScene';

function camoTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4b4f3a';
  ctx.fillRect(0, 0, size, size);
  const colors = ['#3a3d2c', '#5d5a43', '#2f3127', '#6b6650'];
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, 4 + Math.random() * 14, 3 + Math.random() * 8, Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sleeveMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0 });
const gloveMat = new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: 0.75, metalness: 0.05 });
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 14);
const knuckles = new THREE.BoxGeometry(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

/** Places a cylinder mesh between two points. */
function limb(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radiusA: number, radiusB: number) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.scale.set((radiusA + radiusB) / 2, len, (radiusA + radiusB) / 2);
}

interface Casing { mesh: THREE.Mesh; vel: THREE.Vector3; spin: THREE.Vector3; born: number }

function GunRig() {
  const weapon = useGame(s => s.me?.weapon ?? null);
  const visible = useGame(s => !!s.me?.alive && !s.ui.thirdPerson);
  const rig = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Sprite>(null);
  const spec = useMemo(() => buildGun(weapon), [weapon]);
  const twoHanded = isTwoHanded(weapon);
  const isKnife = weapon === 'KNIFE';
  const motion = useRef({ swayX: 0, swayY: 0, lastYaw: 0, lastPitch: 0, drawAt: 0, weapon: '' as string | null, shots: 0 });

  const arms = useMemo(() => {
    if (!sleeveMat.map) {
      sleeveMat.map = camoTexture();
      sleeveMat.needsUpdate = true;
    }
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material) => new THREE.Mesh(geo, mat);
    return {
      rFore: make(cylinder, sleeveMat), rUpper: make(cylinder, sleeveMat), rHand: make(knuckles, gloveMat),
      lFore: make(cylinder, sleeveMat), lUpper: make(cylinder, sleeveMat), lHand: make(knuckles, gloveMat),
    };
  }, []);

  const casings = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 8);
    return Array.from({ length: 10 }, () => {
      const mesh = new THREE.Mesh(geo, gunMaterials().brass);
      mesh.visible = false;
      return { mesh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), born: -1e9 } as Casing;
    });
  }, []);
  const casingIndex = useRef(0);

  useFrame(({ clock }, dt) => {
    const g = rig.current;
    if (!g) return;
    const m = motion.current;
    const now = performance.now();
    g.visible = visible && !local.scoped;
    if (m.weapon !== weapon) {
      m.weapon = weapon;
      m.drawAt = now;
    }
    const def = weaponDef(weapon);
    const ads = local.adsBlend;

    // Mouse sway and walking bob, reduced while aiming.
    const dYaw = local.yaw - m.lastYaw;
    const dPitch = local.pitch - m.lastPitch;
    m.lastYaw = local.yaw;
    m.lastPitch = local.pitch;
    const swayScale = 1 - ads * 0.85;
    m.swayX = THREE.MathUtils.lerp(m.swayX, THREE.MathUtils.clamp(dYaw * 1.6, -0.04, 0.04), 0.12);
    m.swayY = THREE.MathUtils.lerp(m.swayY, THREE.MathUtils.clamp(-dPitch * 1.6, -0.035, 0.035), 0.12);
    const t = clock.elapsedTime;
    const moving = local.grounded ? Math.min(1, local.speed / 5) : 0;
    const rate = local.sprinting ? 13 : 9;
    const bobX = Math.sin(t * rate) * 0.01 * moving * swayScale;
    const bobY = -Math.abs(Math.cos(t * rate)) * 0.01 * moving * swayScale;
    const breathe = Math.sin(t * 1.6) * 0.0025 * swayScale;

    const sinceShot = (now - local.lastShotAt) / 1000;
    const kick = Math.exp(-sinceShot * 18) * (def ? Math.min(1.5, 0.35 + def.recoil * 0.3) : 0.4);
    const me = useGame.getState().me;
    let reload = 0;
    if (me && me.reloadLeft > 0 && def && def.reloadMs > 0) {
      reload = Math.sin(Math.max(0, Math.min(1, 1 - me.reloadLeft / def.reloadMs)) * Math.PI);
    }
    const draw = Math.max(0, 1 - (now - m.drawAt) / 350);
    const sprint = local.sprinting ? 1 : 0;

    const hip = isKnife ? new THREE.Vector3(0.17, -0.17, -0.28)
      : twoHanded ? new THREE.Vector3(0.155, -0.175, -0.2) : new THREE.Vector3(0.16, -0.17, -0.44);
    const adsDist = weapon === 'AK47' ? 0.3 : twoHanded ? 0.13 : 0.36;
    const aim = new THREE.Vector3(0, -spec.sightHeight, -adsDist - spec.sightBack);
    const base = hip.lerp(aim, ads);
    g.position.set(
      base.x + bobX - m.swayX * swayScale,
      base.y + bobY + breathe + m.swayY * swayScale - reload * 0.1 - draw * 0.25 - sprint * 0.04,
      base.z + kick * 0.05 * (1 - ads * 0.5),
    );
    const slash = isKnife ? Math.exp(-sinceShot * 8) : 0;
    g.rotation.set(
      kick * 0.07 * (1 - ads * 0.6) - reload * 0.55 - draw * 0.6 - sprint * 0.35,
      m.swayX * swayScale + slash * 1.0 + sprint * 0.7 + reload * 0.25,
      -m.swayX * 1.5 * swayScale - slash * 0.9 + reload * 0.45,
    );

    // Arms: hands on the weapon, elbows offset down and back.
    const rH = spec.rightHand;
    const rE = rH.clone().add(new THREE.Vector3(0.07, -0.17, 0.26));
    const rS = rE.clone().add(new THREE.Vector3(0.09, -0.12, 0.32));
    limb(arms.rFore, rE, rH, 0.042, 0.032);
    limb(arms.rUpper, rS, rE, 0.055, 0.045);
    arms.rHand.position.copy(rH).add(new THREE.Vector3(0.012, -0.005, 0.01));
    arms.rHand.scale.set(0.045, 0.085, 0.08);
    arms.rHand.rotation.set(-0.25, 0, 0);
    const lH = spec.leftHand ?? rH.clone().add(new THREE.Vector3(-0.03, -0.01, 0.01));
    const lE = lH.clone().add(new THREE.Vector3(-0.16, -0.17, twoHanded ? 0.2 : 0.24));
    const lS = lE.clone().add(new THREE.Vector3(-0.1, -0.12, 0.3));
    const leftVisible = twoHanded || (!isKnife && weapon !== null);
    for (const mesh of [arms.lFore, arms.lUpper, arms.lHand]) mesh.visible = leftVisible;
    limb(arms.lFore, lE, lH, 0.042, 0.032);
    limb(arms.lUpper, lS, lE, 0.055, 0.045);
    arms.lHand.position.copy(lH).add(new THREE.Vector3(-0.01, -0.012, 0));
    arms.lHand.scale.set(0.05, 0.07, 0.085);

    // Muzzle flash
    const flashing = !isKnife && now - effects.localMuzzleAt < 45;
    if (flash.current) {
      flash.current.visible = flashing;
      flash.current.position.copy(spec.muzzle).add(new THREE.Vector3(0, 0, -0.04));
      flash.current.material.rotation = Math.random() * Math.PI;
      flash.current.scale.setScalar((weapon === 'M4A1S' || weapon === 'USP' ? 0.08 : 0.2) * (0.8 + Math.random() * 0.5));
    }

    // Spent casings fly out of the ejection port.
    if (effects.localShots !== m.shots) {
      const fired = effects.localShots > m.shots;
      m.shots = effects.localShots;
      if (fired && !isKnife && weapon !== 'NOVA' && weapon !== 'AWP') {
        const c = casings[casingIndex.current];
        casingIndex.current = (casingIndex.current + 1) % casings.length;
        g.updateMatrixWorld(true);
        c.mesh.position.copy(spec.ejection).applyMatrix4(g.matrixWorld);
        c.vel.set(1.2 + Math.random() * 0.6, 1.0 + Math.random() * 0.6, 0.2 - Math.random() * 0.3);
        c.spin.set(Math.random() * 20, Math.random() * 20, Math.random() * 20);
        c.born = now;
        c.mesh.visible = true;
      }
    }
    for (const c of casings) {
      if (!c.mesh.visible) continue;
      if (now - c.born > 700) {
        c.mesh.visible = false;
        continue;
      }
      c.vel.y -= 9.8 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.spin.x * dt;
      c.mesh.rotation.y += c.spin.y * dt;
      c.mesh.rotation.z += c.spin.z * dt;
    }
  });

  return (
    <>
      <group ref={rig}>
        <primitive object={spec.group} />
        {Object.values(arms).map((mesh, i) => <primitive key={i} object={mesh} />)}
        <sprite ref={flash} visible={false}>
          <spriteMaterial map={flashTexture()} color="#ffd9a0" blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
        </sprite>
      </group>
      {casings.map((c, i) => <primitive key={i} object={c.mesh} />)}
    </>
  );
}

/** Mounts the first-person weapon into the dedicated viewmodel scene rendered by PostFX. */
export default function ViewModelLayer() {
  const { scene } = useThree();
  useEffect(() => {
    viewmodel.scene.environment = scene.environment;
  });
  useFrame(() => {
    if (viewmodel.scene.environment !== scene.environment) viewmodel.scene.environment = scene.environment;
    viewmodel.scene.environmentIntensity = 0.9;
  });
  return createPortal(
    <>
      <ambientLight intensity={0.25} />
      <directionalLight position={[-2, 3, 2]} intensity={1.6} color="#ffeedd" />
      <directionalLight position={[2, 1, -1]} intensity={0.5} color="#c8d8ff" />
      <GunRig />
    </>,
    viewmodel.scene,
  );
}
