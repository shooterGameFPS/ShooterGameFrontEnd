'use client';

import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { effects } from '../../lib/effects';
import { local } from '../../lib/local';
import { useGame, weaponDef } from '../../lib/store';
import { GunMesh, muzzleOffset } from './GunMesh';

const sleeve = new THREE.MeshStandardMaterial({ color: '#3f4a3c', roughness: 0.85 });
const glove = new THREE.MeshStandardMaterial({ color: '#1f2326', roughness: 0.9 });

/** First-person weapon with bob, sway, recoil, reload and draw animations. */
function GunRig() {
  const weapon = useGame(s => s.me?.weapon ?? null);
  const visible = useGame(s => !!s.me?.alive && !s.ui.thirdPerson);
  const rig = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Mesh>(null);
  const flashLight = useRef<THREE.PointLight>(null);
  const motion = useRef({ swayX: 0, swayY: 0, lastYaw: 0, lastPitch: 0, drawAt: 0, weapon: '' as string | null });
  const muzzle = muzzleOffset(weapon);
  const isKnife = weapon === 'KNIFE';
  const isPistol = weapon === 'GLOCK' || weapon === 'USP' || weapon === 'DEAGLE';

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

    // Sway follows mouse movement, bob follows walking.
    const dYaw = local.yaw - m.lastYaw;
    const dPitch = local.pitch - m.lastPitch;
    m.lastYaw = local.yaw;
    m.lastPitch = local.pitch;
    m.swayX = THREE.MathUtils.lerp(m.swayX, THREE.MathUtils.clamp(dYaw * 2.2, -0.06, 0.06), 0.12);
    m.swayY = THREE.MathUtils.lerp(m.swayY, THREE.MathUtils.clamp(-dPitch * 2.2, -0.05, 0.05), 0.12);
    const t = clock.elapsedTime;
    const moving = local.grounded ? Math.min(1, local.speed / 5) : 0;
    const bobRate = local.sprinting ? 13 : 9;
    const bobX = Math.sin(t * bobRate) * 0.012 * moving;
    const bobY = -Math.abs(Math.cos(t * bobRate)) * 0.012 * moving;

    const def = weaponDef(weapon);
    const sinceShot = (now - local.lastShotAt) / 1000;
    const kick = Math.exp(-sinceShot * 16) * (def ? Math.min(1.6, 0.4 + def.recoil * 0.3) : 0.5);

    const me = useGame.getState().me;
    let reloadDip = 0;
    if (me && me.reloadLeft > 0 && def && def.reloadMs > 0) {
      const progress = 1 - me.reloadLeft / def.reloadMs;
      reloadDip = Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI);
    }
    const draw = Math.max(0, 1 - (now - m.drawAt) / 300);
    const sprintTilt = local.sprinting ? 1 : 0;

    const baseX = isKnife ? 0.24 : isPistol ? 0.2 : 0.2;
    const baseY = isKnife ? -0.22 : isPistol ? -0.2 : -0.19;
    const baseZ = isKnife ? -0.38 : isPistol ? -0.46 : -0.36;
    g.position.set(
      baseX + bobX - m.swayX,
      baseY + bobY + m.swayY - reloadDip * 0.12 - draw * 0.22 - sprintTilt * 0.03,
      baseZ + kick * 0.05,
    );
    const slash = isKnife ? Math.exp(-sinceShot * 9) : 0;
    g.rotation.set(
      kick * 0.09 - reloadDip * 0.7 - draw * 0.5 - sprintTilt * 0.25,
      m.swayX * 1.5 + slash * 0.9 + sprintTilt * 0.35,
      m.swayX * -2 - slash * 0.8 + reloadDip * 0.3,
    );

    const flashing = !isKnife && now - effects.localMuzzleAt < 45;
    if (flash.current) {
      flash.current.visible = flashing;
      flash.current.rotation.z = Math.random() * Math.PI;
      flash.current.scale.setScalar(0.7 + Math.random() * 0.6);
    }
    if (flashLight.current) flashLight.current.intensity = flashing ? 3 : 0;
    void dt;
  });

  return (
    <group ref={rig}>
      <GunMesh weapon={weapon} firstPerson />
      {/* Right hand on the grip and forearm */}
      <mesh position={[0.01, -0.09, isKnife ? 0.06 : 0.1]} material={glove}>
        <boxGeometry args={[0.07, 0.08, 0.09]} />
      </mesh>
      <mesh position={[0.05, -0.16, 0.32]} rotation={[0.45, -0.1, 0]} material={sleeve}>
        <boxGeometry args={[0.09, 0.09, 0.42]} />
      </mesh>
      {!isKnife && !isPistol && (
        <>
          <mesh position={[-0.02, -0.06, -0.3]} material={glove}>
            <boxGeometry args={[0.07, 0.06, 0.1]} />
          </mesh>
          <mesh position={[-0.12, -0.16, -0.05]} rotation={[0.35, 0.55, 0]} material={sleeve}>
            <boxGeometry args={[0.09, 0.09, 0.5]} />
          </mesh>
        </>
      )}
      <mesh ref={flash} position={muzzle} visible={false}>
        <planeGeometry args={[0.16, 0.16]} />
        <meshBasicMaterial color="#ffd27a" transparent opacity={0.95} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <pointLight ref={flashLight} position={muzzle} color="#ffb347" distance={2} intensity={0} />
    </group>
  );
}

/**
 * Renders the first-person weapon in its own scene and camera after the world pass, so the
 * gun never clips into walls and keeps a fixed field of view.
 */
export default function ViewModelLayer() {
  const { gl, scene, camera, size } = useThree();
  const vmScene = useMemo(() => new THREE.Scene(), []);
  const vmCamera = useMemo(() => new THREE.PerspectiveCamera(62, 1, 0.01, 10), []);

  useFrame(() => {
    vmCamera.aspect = size.width / Math.max(1, size.height);
    vmCamera.updateProjectionMatrix();
    gl.autoClear = false;
    gl.clear();
    gl.render(scene, camera);
    gl.clearDepth();
    gl.render(vmScene, vmCamera);
  }, 1);

  return createPortal(
    <>
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#e0f2fe', '#4b3f33', 1.2]} />
      <directionalLight position={[2, 3, 1]} intensity={2} />
      <GunRig />
    </>,
    vmScene,
  );
}
