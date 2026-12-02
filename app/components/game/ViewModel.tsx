'use client';

import { useGLTF } from '@react-three/drei';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { effects } from '../../lib/effects';
import { local } from '../../lib/local';
import { useGame, weaponDef } from '../../lib/store';
import { brassMaterial, isTwoHanded, useGun } from './guns';
import { flashTexture } from './sprites';
import { skinFor } from '../../lib/skins';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ANIMS_URL, MIXAMO_URLS, fingerClip, forearmGeometry } from './mixamo';
import { riggedArms, SKIN_URLS } from './rigCharacter';
import { SOLDIER_URL, gripWeapon, handAxes } from './Soldier';
import { applyPole, solveArm, wristFor } from './handIK';

/** Moment of the aiming clips used as the held pose. */
const POSE_TIME = 0.4;
import { viewmodel } from './viewmodelScene';

interface Casing { mesh: THREE.Mesh; vel: THREE.Vector3; spin: THREE.Vector3; born: number }

function GunRig() {
  const weapon = useGame(s => s.me?.weapon ?? null);
  const visible = useGame(s => !!s.me?.alive && s.ui.cameraMode === 'first');
  const rig = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Sprite>(null);
  const gun = useGun(weapon);
  // The first-person copy gets its own materials with a clipping plane: while aiming, the stock sits
  // right under the eye and would fill the bottom of the screen (the cheek hides it in reality).
  const { spec, stockClip } = useMemo(() => {
    const stockClip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6);
    gun.group.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).clone();
      (mesh.material as THREE.Material).clippingPlanes = [stockClip];
      mesh.castShadow = false;
    });
    return { spec: gun, stockClip };
  }, [gun]);
  const twoHanded = isTwoHanded(weapon);
  const isKnife = weapon === 'KNIFE';
  const motion = useRef({ swayX: 0, swayY: 0, lastYaw: 0, lastPitch: 0, drawAt: 0, weapon: '' as string | null, shots: 0 });

  // The player's own character, reduced to arms and hands, posed so its eyes sit at the camera.
  const skin = useGame(s => skinFor(s.room, s.me));

  // Mixamo-rigged characters use their own skinning; the others the auto-rigged soldier's arms.
  const mixamoUrl = MIXAMO_URLS[skin];
  // The auto-rig reference is only needed by skins without a Mixamo rig.
  const soldier = useGLTF(mixamoUrl ?? SOLDIER_URL, false, true);
  const character = useGLTF(mixamoUrl ?? SKIN_URLS[skin], false, true);
  const anims = useGLTF(ANIMS_URL, false, true);
  const body = useMemo(() => {
    let model: THREE.Object3D;
    if (mixamoUrl) {
      model = cloneSkinned(character.scene);
      model.traverse(o => {
        const mesh = o as THREE.SkinnedMesh;
        if (mesh.isSkinnedMesh) {
          mesh.geometry = forearmGeometry(mesh);
          mesh.frustumCulled = false;
        }
      });
    } else {
      model = riggedArms(skin, soldier.scene, character.scene);
      model.scale.setScalar(0.95);
    }
    model.updateWorldMatrix(true, true);
    const bone = (n: string) => model.getObjectByName(`mixamorig${n}`) as THREE.Bone;
    const head = bone('Head').getWorldPosition(new THREE.Vector3());
    // Eyes at the camera; the shoulders sit a little lower than the head bone alone suggests so the
    // forearms rise from the bottom of the screen instead of crossing the view.
    // Only forearms and hands are drawn, so the shoulders can sit level with the eyes: that lets
    // the hands reach a rifle's handguard held out in front.
    model.position.set(-head.x, -head.y - 0.11, -head.z);
    let baseY = model.position.y;
    model.updateWorldMatrix(true, true);
    const bones = {
      rArm: bone('RightArm'), rFore: bone('RightForeArm'), rHand: bone('RightHand'),
      lArm: bone('LeftArm'), lFore: bone('LeftForeArm'), lHand: bone('LeftHand'),
      head: bone('Head'),
    };
    // Auto-rigged arms: a touch longer than the third-person body, first-person weapons are held further out.
    if (!mixamoUrl) [bones.rFore, bones.rHand, bones.lFore, bones.lHand].forEach(b => b.position.multiplyScalar(1.1));
    const fingers = (side: string) => ['Index', 'Middle', 'Ring', 'Pinky']
      .flatMap(f => [1, 2, 3].map(j => bone(`${side}Hand${f}${j}`))).filter(Boolean);
    const armBones = [bones.rArm, bones.rFore, bones.rHand, bones.lArm, bones.lFore, bones.lHand];
    const rest = armBones.map(b => b.quaternion.clone());
    const axes = { Left: handAxes(model, 'Left'), Right: handAxes(model, 'Right') };
    // Animated characters hold the weapon in the authored aiming pose (arms, wrists and fingers from
    // the mocap clip): the weapon sits in the right hand and the whole body is placed so the weapon
    // lands where the view wants it. Only the support hand is moved onto each weapon's handguard.
    const clip = (n: string) => anims.animations.find(a => a.name === n) as THREE.AnimationClip;
    let pose: null | {
      mixer: THREE.AnimationMixer;
      clips: { rifle: THREE.AnimationClip; pistol: THREE.AnimationClip; knife: THREE.AnimationClip };
      /** Hand orientations relative to the weapon in the authored aiming pose. */
      grips: Record<'rifle' | 'pistol', { right: THREE.Quaternion; left: THREE.Quaternion }>;
      current: string;
    } = null;
    if (mixamoUrl) {
      model.position.set(0, 0, 0);
        // The weapon's real direction in the clip: along the line from the shooting hand to the
      // support hand for long guns, along the shooting forearm for pistols; level, up is world up.
      const measure = (c: THREE.AnimationClip, kind: 'rifle' | 'pistol') => {
        const mixer = new THREE.AnimationMixer(model);
        mixer.clipAction(c).play();
        mixer.update(POSE_TIME);
        model.updateWorldMatrix(true, true);
        const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
        const forward = kind === 'rifle' ? at(bones.lHand).sub(at(bones.rHand)) : at(bones.rHand).sub(at(bones.rFore));
        forward.normalize();
        const back = forward.clone().negate();
        const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
        const up = back.clone().cross(right);
        const weaponQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back));
        const inv = weaponQ.clone().invert();
        const grip = {
          right: inv.clone().multiply(bones.rHand.getWorldQuaternion(new THREE.Quaternion())),
          left: inv.clone().multiply(bones.lHand.getWorldQuaternion(new THREE.Quaternion())),
          head: bones.head.getWorldPosition(new THREE.Vector3()),
        };
        mixer.stopAllAction();
        mixer.uncacheRoot(model);
        return grip;
      };
      const grips = { rifle: measure(clip('rifle_idle_aim'), 'rifle'), pistol: measure(clip('pistol_idle'), 'pistol') };
      // Mixamo exports keep the skeleton Z-up until a clip poses it, so the eye is measured in the
      // aiming pose: eyes at the camera, shoulders a little below.
      const head = grips.rifle.head;
      model.position.set(-head.x, -head.y - 0.08, -head.z + 0.05);
      baseY = model.position.y;
      pose = {
        mixer: new THREE.AnimationMixer(model),
        clips: { rifle: clip('rifle_idle_aim'), pistol: clip('pistol_idle'), knife: fingerClip(clip('rifle_idle_aim')) },
        grips, current: '',
      };
    }
    return {
      model, bones, armBones, rest, axes, pose, baseY,
      right: pose ? [] : fingers('Right'), left: pose ? [] : fingers('Left'),
    };
  }, [skin, soldier, character, anims, mixamoUrl]);

  const casings = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 8);
    return Array.from({ length: 10 }, () => {
      const mesh = new THREE.Mesh(geo, brassMaterial());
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

    const hip = isKnife ? new THREE.Vector3(0.21, -0.23, -0.44)
      : twoHanded ? new THREE.Vector3(0.155, -0.175, -0.2) : new THREE.Vector3(0.15, -0.15, -0.38);
    // Distance from the eye to the rear sight when aiming: far enough that the receiver and the
    // shooting hand stay small below the sight line, with the grip itself at least 28 cm out.
    // Eye to rear sight while aiming. With the narrower lens used for aiming (below) the weapon is
    // held a little further out, which keeps the receiver small and undistorted under the sights.
    const adsDist = twoHanded ? Math.max(0.34, 0.36 - spec.sightBack) : 0.55;
    const aim = new THREE.Vector3(0, -spec.sightHeight, -adsDist - spec.sightBack);
    // Aiming narrows the weapon camera's lens (like the world's zoom): far less perspective stretch
    // on a gun this close to the eye. The sight stays on the screen centre at any lens.
    const fov = 60 - 16 * ads;
    if (Math.abs(viewmodel.camera.fov - fov) > 0.01) {
      viewmodel.camera.fov = fov;
      viewmodel.camera.updateProjectionMatrix();
    }
    const base = hip.lerp(aim, ads);
    g.position.set(
      base.x + bobX - m.swayX * swayScale,
      base.y + bobY + breathe + m.swayY * swayScale - reload * 0.1 - draw * 0.25 - sprint * 0.04,
      base.z + kick * 0.05 * (1 - ads * 0.5),
    );
    const slash = isKnife ? Math.exp(-sinceShot * 8) : 0;
    // The knife is held edge-forward with the blade tipped up and in, so it shows past the fist.
    const knifeTilt = isKnife ? 1 : 0;
    g.rotation.set(
      kick * 0.07 * (1 - ads * 0.6) - reload * 0.55 - draw * 0.6 - sprint * 0.35 + knifeTilt * 0.5,
      m.swayX * swayScale + slash * 1.0 + sprint * 0.7 + reload * 0.25 + knifeTilt * 0.35,
      -m.swayX * 1.5 * swayScale - slash * 0.9 + reload * 0.45 - knifeTilt * 0.3,
    );

    // Arms: the character holding the weapon (authored pose, or IK for the knife and auto-rigged arms).
    body.model.visible = g.visible;
    g.updateMatrixWorld(true);
    // Stock clipping plane: keeps what lies in front of the stock while aiming, nothing otherwise.
    if (spec.stockZ !== null && ads > 0.6) {
      const forward = new THREE.Vector3(0, 0, -1).transformDirection(g.matrixWorld);
      stockClip.setFromNormalAndCoplanarPoint(forward, new THREE.Vector3(0, 0, spec.stockZ).applyMatrix4(g.matrixWorld));
    } else {
      stockClip.set(new THREE.Vector3(0, 0, -1), 1e6);
    }

    const kind = isKnife ? 'knife' : twoHanded ? 'rifle' : 'pistol';
    if (body.pose && kind !== 'knife') {
      // Shoulders stay where a player's would be (below and around the eye); the arms reach the
      // weapon with IK, and each hand takes the rotation it has on the weapon in the authored aiming
      // pose, with the clip's finger grip: natural wrists, no stretched arms.
      const pose = body.pose;
      if (pose.current !== kind) {
        pose.current = kind;
        pose.mixer.stopAllAction();
        pose.mixer.clipAction(pose.clips[kind]).play();
      }
      body.model.position.y = body.baseY - ads * (twoHanded ? 0.05 : 0.1);
      pose.mixer.setTime(POSE_TIME);
      body.model.updateWorldMatrix(true, true);
      const gunQ = g.getWorldQuaternion(new THREE.Quaternion());
      const grips = pose.grips[kind];
      const place = (side: 'Left' | 'Right', point: THREE.Vector3, rel: THREE.Quaternion, pole: THREE.Vector3) => {
        const b = side === 'Right'
          ? { upper: body.bones.rArm, lower: body.bones.rFore, hand: body.bones.rHand }
          : { upper: body.bones.lArm, lower: body.bones.lFore, hand: body.bones.lHand };
        const q = gunQ.clone().multiply(rel);
        const finger = body.axes[side].finger.clone().applyQuaternion(q);
        const palm = body.axes[side].palm.clone().applyQuaternion(q);
        const wrist = wristFor(g.localToWorld(point.clone()), finger, palm);
        solveArm(b.upper, b.lower, b.hand, wrist);
        applyPole(b.upper, b.lower, b.hand, pole);
        solveArm(b.upper, b.lower, b.hand, wrist);
        const parentQ = (b.hand.parent as THREE.Object3D).getWorldQuaternion(new THREE.Quaternion());
        b.hand.quaternion.copy(parentQ.invert().multiply(q));
        b.hand.updateWorldMatrix(false, true);
      };
      // Elbows down and slightly out, so the forearms rise from the bottom corners of the screen.
      place('Right', spec.rightHand, grips.right, new THREE.Vector3(0.5, -1, 0.25));
      if (spec.leftHand) {
        const point = twoHanded ? spec.leftHand.clone().setZ(Math.max(spec.leftHand.z, -0.3)) : spec.leftHand;
        place('Left', point, grips.left, new THREE.Vector3(-0.45, -1, 0.25));
      }
    } else {
      // Knife, and characters without a Mixamo rig: hands placed on the weapon with IK.
      if (body.pose) {
        body.model.position.y = body.baseY;
        if (body.pose.current !== 'knife') {
          body.pose.current = 'knife';
          body.pose.mixer.stopAllAction();
          body.pose.mixer.clipAction(body.pose.clips.knife).play();
        }
        body.pose.mixer.setTime(POSE_TIME);
      } else {
        // Pistols are held at arm's length in an isosceles stance: drop the shoulders further so the
        // forearms stay in the lower corners.
        body.model.position.y = body.baseY - ads * (twoHanded ? 0.07 : 0.14);
      }
      body.armBones.forEach((bn, i) => bn.quaternion.copy(body.rest[i]));
      body.model.updateWorldMatrix(true, true);
      gripWeapon({
        bones: body.bones, axes: body.axes, holder: g, scale: 0.95,
        kind,
        rightHand: spec.rightHand,
        leftHand: spec.leftHand && twoHanded ? spec.leftHand.clone().setZ(Math.max(spec.leftHand.z, -0.3)) : spec.leftHand,
        rightPole: new THREE.Vector3(0.6, -1, 0.3 - ads * 0.2),
        leftPole: new THREE.Vector3(-0.6, -1, 0.3 - ads * 0.2),
      });
    }
    for (const f of body.right) f.rotation.z = -0.95;
    for (const f of body.left) f.rotation.z = isKnife ? 0 : 0.95;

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
        <sprite ref={flash} visible={false}>
          <spriteMaterial map={flashTexture()} color="#ffd9a0" blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
        </sprite>
      </group>
      <primitive object={body.model} />
      {casings.map((c, i) => <primitive key={i} object={c.mesh} />)}
    </>
  );
}

/** Mounts the first-person weapon into the dedicated viewmodel scene rendered by PostFX. */
export default function ViewModelLayer() {
  const { scene, gl } = useThree();
  // Only the first-person weapon's materials carry clipping planes (stock hidden while aiming).
  gl.localClippingEnabled = true;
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
      <Suspense fallback={null}>
        <GunRig />
      </Suspense>
    </>,
    viewmodel.scene,
  );
}
