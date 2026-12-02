'use client';

import { Html, useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { effects } from '../../lib/effects';
import { buildGun, isTwoHanded } from './guns';
import { GRIPS, applyPole, handAxes, orientHand, rotateBoneWorld, solveArm, wristFor } from './handIK';
import { ANIMS_URL, DEATHS, DIRS8, GAIT_SPEED, MIXAMO_URLS, ringWeights } from './mixamo';
import { BombMesh } from './Objectives';
import type { SoldierProps } from './Soldier';
import { flashTexture } from './sprites';

type Kind = 'rifle' | 'pistol' | 'knife';

/** A clip to blend this frame; locomotion clips are phase-synced and rate-matched to the speed. */
interface Pick { name: string; weight: number; gaitSpeed?: number }

const X_AXIS = new THREE.Vector3(1, 0, 0);
const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const m = new THREE.Matrix4();

/**
 * A character rigged in Mixamo, driven by the authored rifle/pistol animation packs: 8-way
 * walk/run/sprint and crouch blending, jumps and deaths. The weapon is held by the animated right
 * hand; IK only refines the support hand on the handguard and the knife hold.
 */
export default function MixamoSoldier({ id, skin, name, team, weapon, hasBomb, carryingFlag, showName, getState }: SoldierProps) {
  const charGltf = useGLTF(MIXAMO_URLS[skin] as string, false, true);
  const animGltf = useGLTF(ANIMS_URL, false, true);
  const root = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Sprite>(null);
  const shield = useRef<THREE.Mesh>(null);

  const rig = useMemo(() => {
    const model = cloneSkinned(charGltf.scene) as THREE.Group;
    model.traverse(o => {
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
      }
    });
    const bone = (n: string) => model.getObjectByName(`mixamorig${n}`) as THREE.Bone;
    const bones = {
      spine: bone('Spine'), spine1: bone('Spine1'), spine2: bone('Spine2'), neck: bone('Neck'),
      rArm: bone('RightArm'), rFore: bone('RightForeArm'), rHand: bone('RightHand'),
      lArm: bone('LeftArm'), lFore: bone('LeftForeArm'), lHand: bone('LeftHand'),
    };
    const axes = { Left: handAxes(model, 'Left'), Right: handAxes(model, 'Right') };
    const clips = new Map(animGltf.animations.map(c => [c.name, c]));

    // Where a weapon sits in the right hand, measured in the pose that aims it straight ahead:
    // the gun's rotation relative to the hand and the palm centre in hand space.
    const calibrate = (clipName: string) => {
      const temp = new THREE.AnimationMixer(model);
      temp.clipAction(clips.get(clipName) as THREE.AnimationClip).play();
      temp.update(0.4);
      model.updateWorldMatrix(true, true);
      const hand = bones.rHand;
      const handQ = hand.getWorldQuaternion(new THREE.Quaternion());
      const finger = axes.Right.finger.clone().applyQuaternion(handQ);
      const palm = axes.Right.palm.clone().applyQuaternion(handQ);
      const palmCentre = wristFor(hand.getWorldPosition(new THREE.Vector3()), finger, palm, -1);
      const socket = { rotation: handQ.clone().invert(), palm: hand.worldToLocal(palmCentre) };
      temp.stopAllAction();
      temp.uncacheRoot(model);
      return socket;
    };
    const sockets = { rifle: calibrate('rifle_idle_aim'), pistol: calibrate('pistol_idle') };

    const allBones: THREE.Bone[] = [];
    model.traverse(o => {
      if ((o as THREE.Bone).isBone) allBones.push(o as THREE.Bone);
    });
    // The clips were authored on one character's proportions: scale the animated hip height to
    // this one's so the feet stay on the ground.
    const animHips = animGltf.scene.getObjectByName('mixamorigHips') as THREE.Object3D;
    const hipScale = bone('Hips').position.length() / animHips.position.length();
    const mixer = new THREE.AnimationMixer(model);
    return {
      hips: bone('Hips'), hipScale,
      model, bones, axes, clips, sockets, mixer,
      actions: new Map<string, THREE.AnimationAction>(),
      weights: new Map<string, number>(),
      allBones, saved: allBones.map(b => ({ q: b.quaternion.clone(), p: b.position.clone() })), hasSaved: false,
      phase: 0, dead: false, deathClip: DEATHS[0],
    };
  }, [charGltf, animGltf]);

  useEffect(() => () => {
    // React may remount with the same rig (StrictMode): actions are recreated lazily.
    rig.mixer.stopAllAction();
    rig.actions.clear();
    rig.weights.clear();
  }, [rig]);

  const gun = useMemo(() => buildGun(weapon), [weapon]);
  const gunHolder = useMemo(() => {
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false;
    return holder;
  }, []);
  useEffect(() => {
    gunHolder.clear();
    gunHolder.add(gun.group);
  }, [gun, gunHolder]);

  useFrame(({ clock }, dt) => {
    const s = getState();
    const g = root.current;
    if (!g) return;
    const { bones, mixer } = rig;
    const kind: Kind = weapon === 'KNIFE' ? 'knife' : isTwoHanded(weapon) ? 'rifle' : 'pistol';
    const dead = s.alive === false;
    const crouch = s.crouching || s.anim === 'CROUCH' || s.anim === 'CROUCH_WALK';
    const airborne = s.anim === 'JUMP';

    const action = (clipName: string) => {
      let a = rig.actions.get(clipName);
      if (!a) {
        const clip = rig.clips.get(clipName);
        if (!clip) return null;
        a = mixer.clipAction(clip);
        a.setEffectiveWeight(0);
        a.play();
        rig.actions.set(clipName, a);
        rig.weights.set(clipName, 0);
      }
      return a;
    };

    // ---- choose clips
    const sinY = Math.sin(s.yaw), cosY = Math.cos(s.yaw);
    const forward = -s.velX * sinY - s.velZ * cosY;
    const right = s.velX * cosY - s.velZ * sinY;
    const speed = Math.hypot(forward, right);
    const angle = Math.atan2(right, forward);
    const picks: Pick[] = [];
    const ring = (names: string[], weight: number, speeds: number[]) => {
      const [i, j, t] = ringWeights(angle, names.length);
      picks.push({ name: names[i], weight: weight * (1 - t), gaitSpeed: speeds[i] });
      picks.push({ name: names[j], weight: weight * t, gaitSpeed: speeds[j] });
    };
    const eight = (gait: string, weight: number, gaitSpeed: number) =>
      ring(DIRS8.map(d => `rifle_${gait}_${d}`), weight, DIRS8.map(() => gaitSpeed));
    /** Blends between gaits by speed: [weight-fn input, gait] pairs sorted by speed. */
    const bySpeed = (gaits: { speed: number; add: (w: number) => void }[]) => {
      if (speed <= gaits[0].speed) return gaits[0].add(1);
      for (let i = 0; i < gaits.length - 1; i++) {
        if (speed <= gaits[i + 1].speed) {
          const t = (speed - gaits[i].speed) / (gaits[i + 1].speed - gaits[i].speed);
          gaits[i].add(1 - t);
          gaits[i + 1].add(t);
          return;
        }
      }
      gaits[gaits.length - 1].add(1);
    };

    if (dead) {
      if (!rig.dead) {
        let h = 0;
        for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
        rig.deathClip = crouch ? 'rifle_death_crouch' : DEATHS[Math.abs(h) % DEATHS.length];
        const a = action(rig.deathClip);
        if (a) {
          a.reset();
          a.setLoop(THREE.LoopOnce, 1);
          a.clampWhenFinished = true;
          a.play();
        }
      }
      picks.push({ name: rig.deathClip, weight: 1 });
    } else if (airborne) {
      picks.push({ name: 'rifle_jump_loop', weight: 1 });
    } else if (speed < 0.3) {
      picks.push({ name: crouch ? 'rifle_crouch_aim' : kind === 'pistol' ? 'pistol_idle' : 'rifle_idle_aim', weight: 1 });
    } else if (crouch) {
      eight('walk_crouching', 1, GAIT_SPEED.walk_crouching);
    } else if (kind === 'pistol') {
      const S = GAIT_SPEED;
      bySpeed([
        { speed: S.pistolWalk, add: w => ring(['pistol_walk', 'pistol_strafe_b', 'pistol_walk_back', 'pistol_strafe_a'], w, [S.pistolWalk, S.pistolStrafe, S.pistolWalkBack, S.pistolStrafe]) },
        { speed: S.pistolRun, add: w => ring(['pistol_run', 'pistol_strafe_b', 'pistol_run_back', 'pistol_strafe_a'], w, [S.pistolRun, S.pistolStrafe, S.pistolRunBack, S.pistolStrafe]) },
      ]);
    } else {
      bySpeed([
        { speed: GAIT_SPEED.walk, add: w => eight('walk', w, GAIT_SPEED.walk) },
        { speed: GAIT_SPEED.run, add: w => eight('run', w, GAIT_SPEED.run) },
        { speed: GAIT_SPEED.sprint, add: w => eight('sprint', w, GAIT_SPEED.sprint) },
      ]);
    }
    if (rig.dead && !dead) rig.actions.get(rig.deathClip)?.stop();
    rig.dead = dead;

    // ---- weights, phase-synced locomotion
    const targets = new Map<string, number>();
    let rate = 0, rateWeight = 0;
    for (const p of picks) {
      if (p.weight <= 1e-4) continue;
      const a = action(p.name);
      if (!a) continue;
      targets.set(p.name, (targets.get(p.name) ?? 0) + p.weight);
      if (p.gaitSpeed) {
        rate += p.weight * THREE.MathUtils.clamp(speed / p.gaitSpeed, 0.6, 1.6) / a.getClip().duration;
        rateWeight += p.weight;
      }
    }
    if (rateWeight > 0) rig.phase = (rig.phase + dt * (rate / rateWeight)) % 1;
    const k = 1 - Math.exp(-(dead ? 18 : 10) * dt);
    rig.actions.forEach((a, clipName) => {
      const target = targets.get(clipName) ?? 0;
      const w = (rig.weights.get(clipName) ?? 0) + (target - (rig.weights.get(clipName) ?? 0)) * k;
      rig.weights.set(clipName, w);
      a.setEffectiveWeight(w < 0.002 && target === 0 ? 0 : w);
      const locomotion = /_(walk|run|sprint|strafe)/.test(clipName) && !clipName.includes('death');
      if (locomotion) {
        a.timeScale = 0;
        a.time = rig.phase * a.getClip().duration;
      }
    });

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
    rig.hips.position.multiplyScalar(rig.hipScale);
    g.updateWorldMatrix(true, true);

    gunHolder.visible = !dead;
    if (dead) return;

    // ---- aim up/down: bend the spine around the body's right axis
    const rightAxis = X_AXIS.clone().applyQuaternion(g.getWorldQuaternion(q));
    rotateBoneWorld(bones.spine, rightAxis, s.pitch * 0.3);
    rotateBoneWorld(bones.spine1, rightAxis, s.pitch * 0.3);
    rotateBoneWorld(bones.spine2, rightAxis, s.pitch * 0.25);
    rotateBoneWorld(bones.neck, rightAxis, s.pitch * 0.1);

    // ---- weapon
    const now = performance.now();
    const since = (now - (effects.muzzle.get(id) ?? -1e9)) / 1000;
    const kick = Math.exp(-since * 18);
    const gInverse = m.copy(g.matrixWorld).invert();
    if (kind !== 'knife') {
      // Held by the animated right hand.
      const socket = rig.sockets[kind];
      const gunQ = bones.rHand.getWorldQuaternion(new THREE.Quaternion()).multiply(socket.rotation);
      gunQ.multiply(q.setFromAxisAngle(X_AXIS, kick * (kind === 'pistol' ? 0.25 : 0.08)));
      const palm = bones.rHand.localToWorld(socket.palm.clone());
      const origin = palm.sub(gun.rightHand.clone().applyQuaternion(gunQ));
      origin.add(v.set(0, 0, kick * 0.04).applyQuaternion(gunQ));
      gunHolder.matrix.compose(origin, gunQ, new THREE.Vector3(1, 1, 1)).premultiply(gInverse);
      gunHolder.updateMatrixWorld(true);

      // Support hand onto the handguard (or wrapped over the pistol grip), elbow where it was.
      if (gun.leftHand) {
        const point = kind === 'rifle' ? gun.leftHand.clone().setZ(Math.max(gun.leftHand.z, -0.3)) : gun.leftHand.clone();
        const grip = kind === 'rifle' ? GRIPS.leftRifle : GRIPS.leftPistol;
        const finger = grip.finger.clone().applyQuaternion(gunQ);
        const palmDir = grip.palm.clone().applyQuaternion(gunQ);
        const wrist = wristFor(gunHolder.localToWorld(point), finger, palmDir);
        const shoulder = bones.lArm.getWorldPosition(new THREE.Vector3());
        const pole = bones.lFore.getWorldPosition(new THREE.Vector3())
          .sub(shoulder.lerp(bones.lHand.getWorldPosition(v), 0.5));
        solveArm(bones.lArm, bones.lFore, bones.lHand, wrist);
        applyPole(bones.lArm, bones.lFore, bones.lHand, pole);
        solveArm(bones.lArm, bones.lFore, bones.lHand, wrist);
        orientHand(bones.lHand, rig.axes.Left, finger, palmDir);
      }
    } else {
      // Knife held low in the right hand, blade forward; a slash on attack. The left arm relaxes.
      const slash = since < 0.35 ? Math.sin((since / 0.35) * Math.PI) : 0;
      const chest = (crouch ? 0.82 : 1.22) + s.pitch * 0.1;
      const local = new THREE.Object3D();
      local.position.set(0.2 - slash * 0.35, chest - 0.12 + slash * 0.12, -0.32 - slash * 0.25);
      local.rotation.set(0.35 + s.pitch * 0.5 - slash * 0.6, -slash * 1.2, -0.3 + slash * 0.8, 'YXZ');
      local.updateMatrix();
      gunHolder.matrix.copy(local.matrix);
      gunHolder.updateMatrixWorld(true);
      const gunQ = gunHolder.getWorldQuaternion(new THREE.Quaternion());
      const finger = GRIPS.knife.finger.clone().applyQuaternion(gunQ);
      const palmDir = GRIPS.knife.palm.clone().applyQuaternion(gunQ);
      const wrist = wristFor(gunHolder.localToWorld(gun.rightHand.clone()), finger, palmDir);
      solveArm(bones.rArm, bones.rFore, bones.rHand, wrist);
      applyPole(bones.rArm, bones.rFore, bones.rHand, g.localToWorld(new THREE.Vector3(0.9, -0.9, 0.35)).sub(g.getWorldPosition(v)));
      solveArm(bones.rArm, bones.rFore, bones.rHand, wrist);
      orientHand(bones.rHand, rig.axes.Right, finger, palmDir);
      const rest = g.localToWorld(new THREE.Vector3(-0.24, crouch ? 0.55 : 0.92, 0.02));
      solveArm(bones.lArm, bones.lFore, bones.lHand, rest);
      applyPole(bones.lArm, bones.lFore, bones.lHand, g.localToWorld(new THREE.Vector3(-0.6, 0, 0.6)).sub(g.getWorldPosition(v)));
      solveArm(bones.lArm, bones.lFore, bones.lHand, rest);
    }

    if (flash.current) {
      const on = since < 0.055 && kind !== 'knife';
      flash.current.visible = on;
      if (on) {
        flash.current.position.copy(gun.muzzle);
        flash.current.material.rotation = Math.random() * Math.PI;
        flash.current.scale.setScalar(0.25 + Math.random() * 0.15);
      }
    }
    if (shield.current) {
      shield.current.visible = s.spawnProtected;
      (shield.current.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.sin(clock.elapsedTime * 8) * 0.04;
    }
  });

  return (
    <group ref={root}>
      <primitive object={rig.model} />
      <primitive object={gunHolder}>
        <sprite ref={flash} visible={false}>
          <spriteMaterial map={flashTexture()} color="#ffcf8a" blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
        </sprite>
      </primitive>
      {hasBomb && (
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

Object.values(MIXAMO_URLS).forEach(url => url && useGLTF.preload(url, false, true));
useGLTF.preload(ANIMS_URL, false, true);
