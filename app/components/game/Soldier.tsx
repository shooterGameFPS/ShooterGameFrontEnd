'use client';

import { Html, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { effects } from '../../lib/effects';
import type { Team } from '../../lib/types';
import { buildGun, isTwoHanded } from './guns';
import { BombMesh } from './Objectives';
import { flashTexture } from './sprites';

export const SOLDIER_URL = '/assets/models/soldier.glb';
/** Scaled so the head top sits at ~1.74 m, matching the server hitboxes. */
const SCALE = 0.95;

export interface SoldierState {
  anim: string;
  crouching: boolean;
  pitch: number;
  speed: number;
  spawnProtected: boolean;
}

interface Props {
  id: string;
  name: string;
  team: Team;
  weapon: string | null;
  hasBomb: boolean;
  carryingFlag: Team | null;
  showName: boolean;
  getState: () => SoldierState;
}

/** Uniform colour per side: warm desert for RED, cold urban grey-blue for BLUE. */
const TINT: Record<Team, THREE.Color> = {
  RED: new THREE.Color(0.86, 0.6, 0.48),
  BLUE: new THREE.Color(0.48, 0.58, 0.78),
  NONE: new THREE.Color(0.85, 0.85, 0.85),
};

const tmp = {
  a: new THREE.Vector3(), b: new THREE.Vector3(), t: new THREE.Vector3(), e: new THREE.Vector3(),
  q: new THREE.Quaternion(), qa: new THREE.Quaternion(), qp: new THREE.Quaternion(),
};

/** Cyclic-coordinate-descent IK for an upper arm → forearm → hand chain. */
function solveArm(upper: THREE.Bone, lower: THREE.Bone, hand: THREE.Bone, target: THREE.Vector3) {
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
function applyPole(upper: THREE.Bone, lower: THREE.Bone, hand: THREE.Bone, pole: THREE.Vector3) {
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

export default function Soldier({ id, name, team, weapon, hasBomb, carryingFlag, showName, getState }: Props) {
  const gltf = useGLTF(SOLDIER_URL, false, true);
  const root = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Sprite>(null);
  const shield = useRef<THREE.Mesh>(null);

  const rig = useMemo(() => {
    const model = cloneSkinned(gltf.scene) as THREE.Group;
    model.scale.setScalar(SCALE);
    // The model already faces -Z, the same forward as our cameras and the server's yaw.
    model.traverse(o => {
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
        mat.color.copy(TINT[team]);
        mesh.material = mat;
      }
    });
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
    // Team armband (IFF) on the left upper arm
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(7.5, 7.5, 6, 12, 1, true),
      new THREE.MeshStandardMaterial({
        color: team === 'RED' ? '#c2412c' : team === 'BLUE' ? '#2f6fd6' : '#d4d4d8',
        emissive: team === 'RED' ? '#7a1d10' : team === 'BLUE' ? '#123f8a' : '#333', emissiveIntensity: 0.6,
        side: THREE.DoubleSide, roughness: 0.6,
      }),
    );
    band.position.set(0, 12, 0);
    bones.lArm.add(band);
    const hipsRestY = bones.hips.position.y;
    const mixer = new THREE.AnimationMixer(model);
    const clip = (n: string) => gltf.animations.find(a => a.name === n)!;
    const actions = { idle: mixer.clipAction(clip('Idle')), walk: mixer.clipAction(clip('Walk')), run: mixer.clipAction(clip('Run')) };
    Object.values(actions).forEach(a => {
      a.play();
      a.setEffectiveWeight(0);
    });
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
      allBones, saved, hasSaved: false,
    };
  }, [gltf, team]);

  const gun = useMemo(() => buildGun(weapon), [weapon]);
  const gunHolder = useMemo(() => new THREE.Group(), []);
  useEffect(() => {
    gunHolder.clear();
    gunHolder.add(gun.group);
  }, [gun, gunHolder]);

  useEffect(() => () => {
    rig.mixer.stopAllAction();
  }, [rig]);

  useFrame(({ clock }, dt) => {
    const s = getState();
    const { bones, actions, weights, mixer } = rig;
    const moving = s.anim === 'WALK' || s.anim === 'RUN' || s.anim === 'CROUCH_WALK';
    const crouch = s.crouching || s.anim === 'CROUCH' || s.anim === 'CROUCH_WALK';
    const target = {
      idle: moving ? 0 : 1,
      walk: moving && s.anim !== 'RUN' ? 1 : 0,
      run: s.anim === 'RUN' ? 1 : 0,
    };
    const k = 1 - Math.exp(-10 * dt);
    (Object.keys(weights) as (keyof typeof weights)[]).forEach(n => {
      weights[n] += (target[n] - weights[n]) * k;
      actions[n].setEffectiveWeight(weights[n]);
    });
    actions.walk.timeScale = crouch ? 0.65 : 1;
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

    // Crouch: lower the hips and let leg IK keep the feet planted (knees pre-bent forward).
    rig.crouch += ((crouch ? 1 : 0) - rig.crouch) * (1 - Math.exp(-12 * dt));
    if (rig.crouch > 0.01) {
      rig.model.updateWorldMatrix(true, true);
      const lf = bones.lFoot.getWorldPosition(new THREE.Vector3());
      const rf = bones.rFoot.getWorldPosition(new THREE.Vector3());
      bones.hips.position.y = rig.hipsRestY - rig.crouch * 42;
      bones.lLeg.rotation.x -= rig.crouch * 0.6;
      bones.rLeg.rotation.x -= rig.crouch * 0.6;
      rig.model.updateWorldMatrix(true, true);
      solveArm(bones.lUpLeg, bones.lLeg, bones.lFoot, lf);
      solveArm(bones.rUpLeg, bones.rLeg, bones.rFoot, rf);
    } else {
      bones.hips.position.y = rig.hipsRestY;
    }
    // Upper body faces the aim direction; the head and spine follow the pitch.
    bones.spine.rotation.x += rig.crouch * 0.35;
    bones.spine1.rotation.x -= s.pitch * 0.35;
    bones.spine2.rotation.x -= s.pitch * 0.35;
    bones.neck.rotation.x -= s.pitch * 0.25;

    // Weapon shouldered at chest height, pointing where the player aims.
    const g = root.current;
    if (g) {
      const bob = Math.sin(clock.elapsedTime * (s.anim === 'RUN' ? 13 : 9)) * (moving ? 0.01 : 0.003);
      const twoHanded = isTwoHanded(weapon);
      const chest = (crouch ? 1.0 : 1.3) + bob;
      if (twoHanded) gunHolder.position.set(0.11, chest, -0.26);
      else gunHolder.position.set(0.06, chest + 0.04, -0.42);
      gunHolder.rotation.set(s.pitch, twoHanded ? 0.06 : 0, 0, 'YXZ');
      if (s.anim === 'RUN' && twoHanded) {
        gunHolder.rotation.set(s.pitch * 0.3 - 0.5, 0.45, 0.2, 'YXZ');
      }
      // Turn the chest slightly so the support shoulder comes forward.
      if (twoHanded) bones.spine2.rotation.y += 0.28;
      gunHolder.updateWorldMatrix(true, true);
      g.updateWorldMatrix(true, true);
      const right = gunHolder.localToWorld(tmp.e.copy(gun.rightHand)).clone();
      solveArm(bones.rArm, bones.rFore, bones.rHand, right);
      applyPole(bones.rArm, bones.rFore, bones.rHand, g.localToWorld(new THREE.Vector3(0.9, -0.9, 0.35)).sub(g.getWorldPosition(new THREE.Vector3())));
      solveArm(bones.rArm, bones.rFore, bones.rHand, right);
      if (gun.leftHand) {
        // Support hand on the front of the receiver/handguard, within arm's reach.
        const support = twoHanded ? gun.leftHand.clone().setZ(Math.max(gun.leftHand.z, -0.26)) : gun.leftHand;
        const left = gunHolder.localToWorld(tmp.e.copy(support)).clone();
        solveArm(bones.lArm, bones.lFore, bones.lHand, left);
        applyPole(bones.lArm, bones.lFore, bones.lHand, g.localToWorld(new THREE.Vector3(-0.5, -1, 0.15)).sub(g.getWorldPosition(new THREE.Vector3())));
        solveArm(bones.lArm, bones.lFore, bones.lHand, left);
      }
      // Close the hands around grip and handguard.
      for (const f of rig.fingers.right) f.rotation.z = -0.9;
      for (const f of rig.fingers.left) f.rotation.z = 0.9;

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
