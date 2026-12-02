import * as THREE from 'three';

/**
 * Arm and hand placement shared by the third-person characters and the first-person arms:
 * two-bone IK with an elbow pole, hand orientation from the finger bones and grip definitions.
 */

export const tmp = {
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

/** A hand's finger direction (wrist to middle knuckle) and palm normal, in the hand bone's space. */
export interface HandAxes { finger: THREE.Vector3; palm: THREE.Vector3 }

/**
 * Reads a hand's axes from its finger bones, so it works whatever the skeleton's bone rolls are.
 * With index and pinky the palm is their cross product; skeletons with only thumb and index
 * (Mixamo's lighter rigs) use the thumb, whose offset from the finger axis lies about 18 degrees
 * from the palm normal.
 */
export function handAxes(root: THREE.Object3D, side: 'Left' | 'Right'): HandAxes {
  const bone = (n: string) => root.getObjectByName(`mixamorig${side}Hand${n}`) as THREE.Object3D | undefined;
  const local = (n: string) => (bone(n) as THREE.Object3D).position.clone();
  const finger = local(bone('Middle1') ? 'Middle1' : 'Index1').normalize();
  let palm: THREE.Vector3;
  if (bone('Pinky1')) {
    const across = local('Index1').sub(local('Pinky1'));
    // Right hand: (index - pinky) x finger points out of the palm; mirrored for the left hand.
    palm = side === 'Right' ? across.cross(finger) : finger.clone().cross(across);
  } else {
    // Without a thumb (Mixamo's index-only rigs), its side is the hand's local +X (right) / -X
    // (left) in Mixamo FBX exports.
    const thumb = bone('Thumb1') ? local('Thumb1').normalize() : new THREE.Vector3(side === 'Right' ? 1 : -1, 0, 0);
    palm = thumb.addScaledVector(finger, -thumb.dot(finger)).normalize()
      .applyAxisAngle(finger, side === 'Right' ? -0.3 : 0.33);
  }
  palm.addScaledVector(finger, -palm.dot(finger)).normalize();
  return { finger, palm };
}

const basisA = new THREE.Matrix4();
const basisB = new THREE.Matrix4();
const fw = new THREE.Vector3();
const pw = new THREE.Vector3();
const bw = new THREE.Vector3();

/** Turns a hand so its fingers point along `finger` and its palm faces `palm` (world directions). */
export function orientHand(hand: THREE.Bone, axes: HandAxes, finger: THREE.Vector3, palm: THREE.Vector3) {
  fw.copy(finger).normalize();
  pw.copy(palm).addScaledVector(fw, -palm.dot(fw)).normalize();
  bw.crossVectors(fw, pw);
  basisA.makeBasis(axes.finger, axes.palm, tmp.e.crossVectors(axes.finger, axes.palm));
  basisB.makeBasis(fw, pw, bw);
  basisB.multiply(basisA.transpose());
  tmp.qa.setFromRotationMatrix(basisB);
  (hand.parent as THREE.Object3D).getWorldQuaternion(tmp.qp);
  hand.quaternion.copy(tmp.qp.invert().multiply(tmp.qa));
  hand.updateWorldMatrix(false, true);
}

/** Wrist position that puts the palm centre on a grip, given the hand's world finger/palm directions. */
export function wristFor(grip: THREE.Vector3, finger: THREE.Vector3, palm: THREE.Vector3, scale = 1) {
  fw.copy(finger).normalize();
  pw.copy(palm).addScaledVector(fw, -palm.dot(fw)).normalize();
  return grip.clone().addScaledVector(fw, -0.065 * scale).addScaledVector(pw, -0.03 * scale);
}

/**
 * How each hand holds each kind of weapon, in the weapon's space (forward -Z, up +Y, right +X):
 * the direction the fingers point and the direction the palm faces.
 */
export const GRIPS = {
  // Pistol grip (pistols and rifles): fingers forward around the grip, palm against its right side.
  right: { finger: new THREE.Vector3(-0.15, -0.3, -1), palm: new THREE.Vector3(-1, 0, 0) },
  // Rifle handguard: hand underneath, palm up, fingers wrapping the right side.
  leftRifle: { finger: new THREE.Vector3(0.5, 0.15, -1), palm: new THREE.Vector3(0.2, 1, 0.1) },
  // Pistol support hand wrapped over the shooting hand's fingers.
  leftPistol: { finger: new THREE.Vector3(0.1, -0.35, -1), palm: new THREE.Vector3(1, 0.15, 0) },
  // Knife in a hammer grip, blade forward: knuckles along the handle, thumb toward the blade.
  knife: { finger: new THREE.Vector3(-0.35, -1, 0.1), palm: new THREE.Vector3(-1, 0.1, 0) },
};

interface ArmBones {
  rArm: THREE.Bone; rFore: THREE.Bone; rHand: THREE.Bone;
  lArm: THREE.Bone; lFore: THREE.Bone; lHand: THREE.Bone;
}

/**
 * Puts both hands on a weapon: the arms reach (two-bone IK with the elbows toward the poles) so
 * the palms sit on the grips, and each hand is turned to wrap its grip.
 */
export function gripWeapon(o: {
  bones: ArmBones;
  axes: { Left: HandAxes; Right: HandAxes };
  holder: THREE.Object3D;
  rightHand: THREE.Vector3;
  leftHand: THREE.Vector3 | null;
  kind: 'rifle' | 'pistol' | 'knife';
  rightPole: THREE.Vector3;
  leftPole: THREE.Vector3;
  scale: number;
}) {
  const { bones, axes, holder, kind } = o;
  const q = holder.getWorldQuaternion(new THREE.Quaternion());
  const dir = (v: THREE.Vector3) => v.clone().applyQuaternion(q);
  const reach = (upper: THREE.Bone, lower: THREE.Bone, hand: THREE.Bone, handAxes: HandAxes, point: THREE.Vector3,
    grip: { finger: THREE.Vector3; palm: THREE.Vector3 }, pole: THREE.Vector3) => {
    const finger = dir(grip.finger), palm = dir(grip.palm);
    const wrist = wristFor(holder.localToWorld(point.clone()), finger, palm, o.scale);
    solveArm(upper, lower, hand, wrist);
    applyPole(upper, lower, hand, pole);
    solveArm(upper, lower, hand, wrist);
    orientHand(hand, handAxes, finger, palm);
  };
  reach(bones.rArm, bones.rFore, bones.rHand, axes.Right, o.rightHand, kind === 'knife' ? GRIPS.knife : GRIPS.right, o.rightPole);
  if (kind !== 'knife' && o.leftHand) {
    reach(bones.lArm, bones.lFore, bones.lHand, axes.Left, o.leftHand, kind === 'pistol' ? GRIPS.leftPistol : GRIPS.leftRifle, o.leftPole);
  }
}

const WORLD_AXIS_Q = new THREE.Quaternion();
const PARENT_Q = new THREE.Quaternion();
const BONE_Q = new THREE.Quaternion();

/** Rotates a bone around a world-space axis through its own origin, keeping its children attached. */
export function rotateBoneWorld(bone: THREE.Object3D, axisWorld: THREE.Vector3, angle: number) {
  if (Math.abs(angle) < 1e-5) return;
  WORLD_AXIS_Q.setFromAxisAngle(axisWorld, angle);
  bone.getWorldQuaternion(BONE_Q).premultiply(WORLD_AXIS_Q);
  (bone.parent as THREE.Object3D).getWorldQuaternion(PARENT_Q);
  bone.quaternion.copy(PARENT_Q.invert().multiply(BONE_Q));
  bone.updateWorldMatrix(false, true);
}

const keepQ = new THREE.Quaternion();
const parentQ = new THREE.Quaternion();

/**
 * Moves a hand so its palm centre lands on `palmPoint` while keeping the hand's current (animated)
 * orientation: the arm reaches with two-bone IK, the elbow toward `pole`, and the wrist keeps the
 * authored angle, which looks far more natural than forcing a computed grip.
 */
export function reachKeepingHand(upper: THREE.Bone, lower: THREE.Bone, hand: THREE.Bone, axes: HandAxes, palmPoint: THREE.Vector3, pole: THREE.Vector3, scale = 1) {
  hand.getWorldQuaternion(keepQ);
  const finger = axes.finger.clone().applyQuaternion(keepQ);
  const palm = axes.palm.clone().applyQuaternion(keepQ);
  const wrist = wristFor(palmPoint, finger, palm, scale);
  solveArm(upper, lower, hand, wrist);
  applyPole(upper, lower, hand, pole);
  solveArm(upper, lower, hand, wrist);
  (hand.parent as THREE.Object3D).getWorldQuaternion(parentQ);
  hand.quaternion.copy(parentQ.invert().multiply(keepQ));
  hand.updateWorldMatrix(false, true);
}

/**
 * The weapon's rotation in an aiming clip, from the hands: along the line from the shooting hand to
 * the support hand for long guns, along the shooting forearm for pistols; level, up is world up.
 */
export function weaponRotationInPose(bones: { rHand: THREE.Bone; lHand: THREE.Bone; rFore: THREE.Bone }, kind: 'rifle' | 'pistol') {
  const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
  const forward = kind === 'rifle' ? at(bones.lHand).sub(at(bones.rHand)) : at(bones.rHand).sub(at(bones.rFore));
  forward.normalize();
  const back = forward.clone().negate();
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back));
}

/**
 * Where a weapon sits in an animated right hand: measured once in an aiming clip (the model at the
 * origin, facing -Z), as the weapon's rotation relative to the hand and the palm centre in hand
 * space. `along` picks the weapon's direction in the clip: straight ahead (the full body aims where
 * it faces, third person), or along the hands (first-person arms, placed around the weapon).
 */
export function weaponSocket(model: THREE.Object3D, clip: THREE.AnimationClip, bones: { rHand: THREE.Bone; lHand: THREE.Bone; rFore: THREE.Bone; lFore: THREE.Bone }, axes: HandAxes, kind: 'rifle' | 'pistol', time = 0.4, along: 'ahead' | 'hands' = 'ahead') {
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  mixer.update(time);
  model.updateWorldMatrix(true, true);
  const hand = bones.rHand;
  const handQ = hand.getWorldQuaternion(new THREE.Quaternion());
  const finger = axes.finger.clone().applyQuaternion(handQ);
  const palm = axes.palm.clone().applyQuaternion(handQ);
  const palmCentre = wristFor(hand.getWorldPosition(new THREE.Vector3()), finger, palm, -1);
  const weaponQ = along === 'hands' ? weaponRotationInPose(bones, kind) : new THREE.Quaternion();
  const socket = {
    rotation: handQ.clone().invert().multiply(weaponQ),
    palm: hand.worldToLocal(palmCentre.clone()),
    /** Hand rotations relative to the weapon in the clip. */
    rightRel: weaponQ.clone().invert().multiply(handQ),
    leftRel: weaponQ.clone().invert().multiply(bones.lHand.getWorldQuaternion(new THREE.Quaternion())),
    /** Palm centre from the hand bone, in the hand's rotation frame (metres). */
    palmOffset: palmCentre.clone().sub(hand.getWorldPosition(new THREE.Vector3())).applyQuaternion(handQ.clone().invert()),
    /** Support hand relative to the shooting hand in the clip (position in metres, rotation). */
    leftPos: bones.lHand.getWorldPosition(new THREE.Vector3()).sub(hand.getWorldPosition(new THREE.Vector3())).applyQuaternion(handQ.clone().invert()),
    leftQ: handQ.clone().invert().multiply(bones.lHand.getWorldQuaternion(new THREE.Quaternion())),
  };
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  return socket;
}

export type WeaponSocket = ReturnType<typeof weaponSocket>;

/** World matrix of a weapon held in `hand` through `socket`, its grip point `grip` on the palm. */
export function weaponInHand(hand: THREE.Bone, socket: WeaponSocket, grip: THREE.Vector3, target = new THREE.Matrix4()) {
  const q = hand.getWorldQuaternion(new THREE.Quaternion()).multiply(socket.rotation);
  const origin = hand.localToWorld(socket.palm.clone()).sub(grip.clone().applyQuaternion(q));
  return target.compose(origin, q, new THREE.Vector3(1, 1, 1));
}

/**
 * Moves part of a hand's twist (its roll around the forearm) into the forearm, so the skin around the
 * wrist doesn't wring like a towel when the hand is turned far from the arm's own roll.
 */
export function untwistForearm(lower: THREE.Bone, hand: THREE.Bone, amount = 0.7) {
  const handWorld = hand.getWorldQuaternion(new THREE.Quaternion());
  const axis = hand.position.clone().normalize();
  const local = hand.quaternion;
  const along = axis.multiplyScalar(local.x * axis.x + local.y * axis.y + local.z * axis.z);
  const twist = new THREE.Quaternion(along.x, along.y, along.z, local.w).normalize();
  if (twist.w < 0) twist.set(-twist.x, -twist.y, -twist.z, -twist.w);
  lower.quaternion.multiply(new THREE.Quaternion().slerp(twist, amount));
  lower.updateWorldMatrix(false, true);
  const parent = lower.getWorldQuaternion(new THREE.Quaternion());
  hand.quaternion.copy(parent.invert().multiply(handWorld));
  hand.updateWorldMatrix(false, true);
}
