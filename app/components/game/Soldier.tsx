'use client';

import { Html, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { effects } from '../../lib/effects';
import type { Team } from '../../lib/types';
import { buildGun, isTwoHanded } from './guns';
import { BombMesh } from './Objectives';
import { flashTexture } from './sprites';
import { riggedCharacter, SKIN_URLS, type CharacterSkin } from './rigCharacter';

export const SOLDIER_URL = '/assets/models/soldier.glb';
/** Scaled so the head top sits at ~1.74 m, matching the server hitboxes. */
const SCALE = 0.95;

export interface SoldierState {
  anim: string;
  crouching: boolean;
  pitch: number;
  speed: number;
  spawnProtected: boolean;
  /** World-space horizontal velocity (m/s), used to pick and orient the gait. */
  velX: number;
  velZ: number;
  /** Facing yaw of the body. */
  yaw: number;
}

interface Props {
  id: string;
  skin: CharacterSkin;
  name: string;
  team: Team;
  weapon: string | null;
  hasBomb: boolean;
  carryingFlag: Team | null;
  showName: boolean;
  getState: () => SoldierState;
}


const tmp = {
  a: new THREE.Vector3(), b: new THREE.Vector3(), t: new THREE.Vector3(), e: new THREE.Vector3(),
  q: new THREE.Quaternion(), qa: new THREE.Quaternion(), qp: new THREE.Quaternion(),
};

/** Cyclic-coordinate-descent IK for an upper arm → forearm → hand chain. */
export function solveArm(upper: THREE.Bone, lower: THREE.Bone, hand: THREE.Bone, target: THREE.Vector3) {
  const chain = [lower, upper];
  for (let iter = 0; iter < 8; iter++) {
    for (const bone of chain) {
      bone.updateWorldMatrix(true, true);
      bone.getWorldPosition(tmp.b);
      hand.getWorldPosition(tmp.e);
      const toEnd = tmp.a.subVectors(tmp.e, tmp.b).normalize();
      const toTarget = tmp.t.subVectors(target, tmp.b).normalize();
      if (toEnd.dot(toTarget) > 0.99995) continue;
      tmp.q.setFromUnitVectors(toEnd, toTarget);
      bone.getWorldQuaternion(tmp.qa);
      tmp.qa.premultiply(tmp.q);
      (bone.parent as THREE.Object3D).getWorldQuaternion(tmp.qp);
      bone.quaternion.copy(tmp.qp.invert().multiply(tmp.qa));
    }
  }
  upper.updateWorldMatrix(true, true);
}

const axis = new THREE.Vector3();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

/**
 * Swivels an already-solved arm around the shoulder→hand axis so the elbow points toward
 * `pole` (world direction). The hand position is unchanged.
 */
export function applyPole(upper: THREE.Bone, lower: THREE.Bone, hand: THREE.Bone, pole: THREE.Vector3) {
  const S = upper.getWorldPosition(new THREE.Vector3());
  const E = lower.getWorldPosition(new THREE.Vector3());
  const H = hand.getWorldPosition(new THREE.Vector3());
  axis.subVectors(H, S);
  if (axis.lengthSq() < 1e-6) return;
  axis.normalize();
  v1.subVectors(E, S).addScaledVector(axis, -E.clone().sub(S).dot(axis));
  v2.copy(pole).addScaledVector(axis, -pole.dot(axis));
  if (v1.lengthSq() < 1e-8 || v2.lengthSq() < 1e-8) return;
  v1.normalize();
  v2.normalize();
  let angle = Math.acos(THREE.MathUtils.clamp(v1.dot(v2), -1, 1));
  if (new THREE.Vector3().crossVectors(v1, v2).dot(axis) < 0) angle = -angle;
  tmp.q.setFromAxisAngle(axis, angle);
  upper.getWorldQuaternion(tmp.qa);
  tmp.qa.premultiply(tmp.q);
  (upper.parent as THREE.Object3D).getWorldQuaternion(tmp.qp);
  upper.quaternion.copy(tmp.qp.invert().multiply(tmp.qa));
  upper.updateWorldMatrix(true, true);
}

const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** Rotates a bone around the world vertical axis, keeping its children attached. */
function yawBone(bone: THREE.Bone, angle: number) {
  if (Math.abs(angle) < 1e-4) return;
  tmp.q.setFromAxisAngle(WORLD_UP, angle);
  bone.getWorldQuaternion(tmp.qa).premultiply(tmp.q);
  (bone.parent as THREE.Object3D).getWorldQuaternion(tmp.qp);
  bone.quaternion.copy(tmp.qp.invert().multiply(tmp.qa));
  bone.updateWorldMatrix(false, true);
}

/** Real-world speeds (m/s) at which the authored walk/run cycles have planted feet. */
const WALK_SPEED = 1.5;
const RUN_SPEED = 4.2;

export default function Soldier({ id, skin, name, team, weapon, hasBomb, carryingFlag, showName, getState }: Props) {
  const gltf = useGLTF(SOLDIER_URL, false, true);
  const character = useGLTF(SKIN_URLS[skin], false, true);
  const root = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Sprite>(null);
  const shield = useRef<THREE.Mesh>(null);

  const rig = useMemo(() => {
    const model = riggedCharacter(skin, gltf.scene, character.scene) as THREE.Group;
    model.scale.setScalar(SCALE);
    const bone = (n: string) => model.getObjectByName(`mixamorig${n}`) as THREE.Bone;
    const bones = {
      hips: bone('Hips'), spine: bone('Spine'), spine1: bone('Spine1'), spine2: bone('Spine2'), neck: bone('Neck'), head: bone('Head'),
      rArm: bone('RightArm'), rFore: bone('RightForeArm'), rHand: bone('RightHand'),
      lArm: bone('LeftArm'), lFore: bone('LeftForeArm'), lHand: bone('LeftHand'),
      lUpLeg: bone('LeftUpLeg'), lLeg: bone('LeftLeg'), rUpLeg: bone('RightUpLeg'), rLeg: bone('RightLeg'),
      lFoot: bone('LeftFoot'), rFoot: bone('RightFoot'),
    };
    const fingers = {
      right: FINGERS.flatMap(f => [1, 2, 3].map(j => bone(`RightHand${f}${j}`))).filter(Boolean),
      left: FINGERS.flatMap(f => [1, 2, 3].map(j => bone(`LeftHand${f}${j}`))).filter(Boolean),
    };
    const hipsRestY = bones.hips.position.y;
    const mixer = new THREE.AnimationMixer(model);
    const clip = (n: string) => gltf.animations.find(a => a.name === n)!;
    const actions = { idle: mixer.clipAction(clip('Idle')), walk: mixer.clipAction(clip('Walk')), run: mixer.clipAction(clip('Run')) };
    Object.values(actions).forEach(a => a.setEffectiveWeight(0));
    actions.idle.setEffectiveWeight(1);
    // Every bone, with a slot for its animated (pre-procedural) pose. AnimationMixer only writes a
    // bone when the sampled value changes, so procedural edits must be undone before each update
    // or they would accumulate frame after frame at high frame rates.
    const allBones: THREE.Bone[] = [];
    model.traverse(o => {
      if ((o as THREE.Bone).isBone) allBones.push(o as THREE.Bone);
    });
    const saved = allBones.map(b => ({ q: b.quaternion.clone(), p: b.position.clone() }));
    model.userData.mixer = mixer;
    return {
      model, bones, fingers, hipsRestY, mixer, actions, weights: { idle: 1, walk: 0, run: 0 }, crouch: 0,
      allBones, saved, hasSaved: false, air: 0, landing: 0, legYaw: 0, lastMuzzle: 0,
    };
  }, [gltf, character, skin]);

  const gun = useMemo(() => buildGun(weapon), [weapon]);
  const gunHolder = useMemo(() => new THREE.Group(), []);
  useEffect(() => {
    gunHolder.clear();
    gunHolder.add(gun.group);
  }, [gun, gunHolder]);

  // Started here rather than when the rig is built: React (StrictMode in development) may unmount
  // and remount the component with the same rig, and the cleanup stops every action.
  useEffect(() => {
    Object.values(rig.actions).forEach(a => a.play());
    return () => {
      rig.mixer.stopAllAction();
    };
  }, [rig]);

  useFrame(({ clock }, dt) => {
    const s = getState();
    const { bones, actions, weights, mixer } = rig;
    const crouch = s.crouching || s.anim === 'CROUCH' || s.anim === 'CROUCH_WALK';
    const airborne = s.anim === 'JUMP';

    // Gait from the real velocity relative to where the body faces.
    const sinY = Math.sin(s.yaw), cosY = Math.cos(s.yaw);
    const forward = -s.velX * sinY - s.velZ * cosY;
    const right = s.velX * cosY - s.velZ * sinY;
    const speed = Math.hypot(forward, right);
    const moving = speed > 0.35 && !airborne;
    let moveAngle = Math.atan2(right, forward); // 0 forward, +pi/2 right
    let direction = 1;
    if (Math.abs(moveAngle) > Math.PI * 0.6) {
      direction = -1; // walking backwards: mirror the angle and play the cycle in reverse
      moveAngle = moveAngle - Math.sign(moveAngle) * Math.PI;
    }
    const legYawTarget = moving ? THREE.MathUtils.clamp(moveAngle, -1.25, 1.25) : 0;
    rig.legYaw += (legYawTarget - rig.legYaw) * (1 - Math.exp(-10 * dt));

    const useRun = moving && !crouch && speed > 2.7;
    const target = { idle: moving ? 0 : 1, walk: moving && !useRun ? 1 : 0, run: useRun ? 1 : 0 };
    const k = 1 - Math.exp(-10 * dt);
    (Object.keys(weights) as (keyof typeof weights)[]).forEach(n => {
      weights[n] += (target[n] - weights[n]) * k;
      actions[n].setEffectiveWeight(weights[n]);
    });
    actions.walk.timeScale = direction * THREE.MathUtils.clamp(speed / (crouch ? 1.05 : WALK_SPEED), 0.55, 2.2);
    actions.run.timeScale = direction * THREE.MathUtils.clamp(speed / RUN_SPEED, 0.75, 1.7);

    if (rig.hasSaved) {
      rig.allBones.forEach((b, i) => {
        b.quaternion.copy(rig.saved[i].q);
        b.position.copy(rig.saved[i].p);
      });
    }
    mixer.update(Math.min(dt, 0.1));
    rig.allBones.forEach((b, i) => {
      rig.saved[i].q.copy(b.quaternion);
      rig.saved[i].p.copy(b.position);
    });
    rig.hasSaved = true;

    // Lower body turns toward the movement, the torso turns back to keep aiming forward.
    rig.model.updateWorldMatrix(true, true);
    yawBone(bones.hips, -rig.legYaw);
    yawBone(bones.spine, rig.legYaw * 0.45);
    yawBone(bones.spine1, rig.legYaw * 0.3);
    yawBone(bones.spine2, rig.legYaw * 0.25);

    // Jump: tuck the legs; landing: a short knee dip.
    const wasAir = rig.air > 0.5;
    rig.air += ((airborne ? 1 : 0) - rig.air) * (1 - Math.exp(-14 * dt));
    if (wasAir && !airborne) rig.landing = 1;
    rig.landing = Math.max(0, rig.landing - dt * 4);
    rig.crouch += ((crouch ? 1 : 0) - rig.crouch) * (1 - Math.exp(-12 * dt));
    const dip = Math.max(rig.crouch, rig.landing * 0.45);

    if (dip > 0.01 || rig.air > 0.01) {
      rig.model.updateWorldMatrix(true, true);
      const lf = bones.lFoot.getWorldPosition(new THREE.Vector3());
      const rf = bones.rFoot.getWorldPosition(new THREE.Vector3());
      bones.hips.position.y = rig.hipsRestY - dip * 42;
      bones.lLeg.rotation.x -= Math.max(dip, rig.air) * 0.6;
      bones.rLeg.rotation.x -= Math.max(dip, rig.air) * 0.6;
      rig.model.updateWorldMatrix(true, true);
      if (rig.air > 0.01) {
        // Feet pulled up under the body while airborne (left a bit higher than right).
        const lift = (v: THREE.Vector3, h: number) => v.add(new THREE.Vector3(0, h * rig.air, 0));
        lift(lf, 0.38);
        lift(rf, 0.26);
      }
      solveArm(bones.lUpLeg, bones.lLeg, bones.lFoot, lf);
      solveArm(bones.rUpLeg, bones.rLeg, bones.rFoot, rf);
    } else {
      bones.hips.position.y = rig.hipsRestY;
    }
    bones.spine.rotation.x += dip * 0.35;
    bones.spine1.rotation.x -= s.pitch * 0.35;
    bones.spine2.rotation.x -= s.pitch * 0.35;
    bones.neck.rotation.x -= s.pitch * 0.25;

    const g = root.current;
    if (g) {
      const kind = weapon === 'KNIFE' ? 'knife' : isTwoHanded(weapon) ? 'rifle' : 'pistol';
      const cycle = clock.elapsedTime * (useRun ? 12 : 8);
      const bob = moving ? Math.sin(cycle) * (useRun ? 0.018 : 0.01) : Math.sin(clock.elapsedTime * 1.8) * 0.003;
      const chest = (dip > 0.5 ? 1.02 : 1.31) - dip * 0.05 + bob;
      const now = performance.now();
      const since = (now - (effects.muzzle.get(id) ?? -1e9)) / 1000;
      const kick = Math.exp(-since * 18);
      const sprinting = useRun && speed > 5.6 && direction > 0;

      if (kind === 'rifle') {
        gunHolder.position.set(0.12, chest, -0.25 + kick * 0.05);
        gunHolder.rotation.set(s.pitch + kick * 0.1, 0.05, 0, 'YXZ');
        if (sprinting) gunHolder.rotation.set(s.pitch * 0.3 - 0.55, 0.5, 0.25, 'YXZ');
        bones.spine2.rotation.y += 0.28;
      } else if (kind === 'pistol') {
        // Isosceles stance: arms extended, both hands on the grip.
        gunHolder.position.set(0.03, chest + 0.06, -0.5 + kick * 0.04);
        gunHolder.rotation.set(s.pitch + kick * 0.25, 0, 0, 'YXZ');
        if (sprinting) {
          gunHolder.position.set(0.16, chest - 0.08, -0.28);
          gunHolder.rotation.set(-0.9, 0.2, 0, 'YXZ');
        }
      } else {
        // Knife held low in the right hand, blade forward; a slash on attack.
        const slash = since < 0.35 ? Math.sin((since / 0.35) * Math.PI) : 0;
        gunHolder.position.set(0.2 - slash * 0.35, chest - 0.22 + slash * 0.12, -0.3 - slash * 0.25);
        gunHolder.rotation.set(0.35 + s.pitch * 0.5 - slash * 0.6, -slash * 1.2, -0.3 + slash * 0.8, 'YXZ');
      }
      gunHolder.updateWorldMatrix(true, true);
      g.updateWorldMatrix(true, true);
      const origin = g.getWorldPosition(new THREE.Vector3());
      const right = gunHolder.localToWorld(tmp.e.copy(gun.rightHand)).clone();
      const rPole = kind === 'pistol' ? new THREE.Vector3(0.5, -1, 0.2) : new THREE.Vector3(0.9, -0.9, 0.35);
      solveArm(bones.rArm, bones.rFore, bones.rHand, right);
      applyPole(bones.rArm, bones.rFore, bones.rHand, g.localToWorld(rPole).sub(origin));
      solveArm(bones.rArm, bones.rFore, bones.rHand, right);
      if (kind !== 'knife' && gun.leftHand) {
        const support = kind === 'rifle' ? gun.leftHand.clone().setZ(Math.max(gun.leftHand.z, -0.26)) : gun.leftHand.clone();
        const left = gunHolder.localToWorld(tmp.e.copy(support)).clone();
        const lPole = kind === 'pistol' ? new THREE.Vector3(-0.5, -1, 0.2) : new THREE.Vector3(-0.5, -1, 0.15);
        solveArm(bones.lArm, bones.lFore, bones.lHand, left);
        applyPole(bones.lArm, bones.lFore, bones.lHand, g.localToWorld(lPole).sub(origin));
        solveArm(bones.lArm, bones.lFore, bones.lHand, left);
      }
      for (const f of rig.fingers.right) f.rotation.z = -0.9;
      if (kind !== 'knife') for (const f of rig.fingers.left) f.rotation.z = 0.9;

      if (flash.current) {
        const since = performance.now() - (effects.muzzle.get(id) ?? -1e9);
        const on = since < 55 && weapon !== 'KNIFE';
        flash.current.visible = on;
        if (on) {
          flash.current.position.copy(gun.muzzle);
          flash.current.material.rotation = Math.random() * Math.PI;
          flash.current.scale.setScalar(0.25 + Math.random() * 0.15);
        }
      }
    }
    if (shield.current) {
      shield.current.visible = s.spawnProtected;
      (shield.current.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.sin(clock.elapsedTime * 8) * 0.04;
    }
  });

  const spineBack = rig.bones.spine2;

  return (
    <group ref={root}>
      <primitive object={rig.model} />
      <primitive object={gunHolder}>
        <sprite ref={flash} visible={false}>
          <spriteMaterial map={flashTexture()} color="#ffcf8a" blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
        </sprite>
      </primitive>
      {hasBomb && spineBack && (
        <group position={[0, 1.25, 0.22]} rotation={[Math.PI / 2, 0, 0]}>
          <BombMesh scale={0.8} />
        </group>
      )}
      {carryingFlag && (
        <group position={[0.15, 1.1, 0.25]} rotation={[0.25, 0, -0.2]}>
          <mesh position={[0, 0.65, 0]}>
            <cylinderGeometry args={[0.015, 0.015, 1.4]} />
            <meshStandardMaterial color="#9ca3af" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 1.15, 0.28]}>
            <boxGeometry args={[0.01, 0.4, 0.55]} />
            <meshStandardMaterial color={carryingFlag === 'RED' ? '#b91c1c' : '#1d4ed8'} roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}
      <mesh ref={shield} position={[0, 0.9, 0]} visible={false}>
        <sphereGeometry args={[0.95, 20, 14]} />
        <meshBasicMaterial color="#fde68a" transparent opacity={0.12} depthWrite={false} />
      </mesh>
      {showName && (
        <Html position={[0, 2.05, 0]} center distanceFactor={14} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div
            className="whitespace-nowrap px-1.5 text-[11px] font-semibold tracking-wide"
            style={{ color: team === 'RED' ? '#fca5a5' : team === 'BLUE' ? '#93c5fd' : '#e5e7eb', textShadow: '0 1px 3px #000' }}
          >
            {name}
          </div>
        </Html>
      )}
    </group>
  );
}

useGLTF.preload(SOLDIER_URL, false, true);
Object.values(SKIN_URLS).forEach(url => useGLTF.preload(url, false, true));
