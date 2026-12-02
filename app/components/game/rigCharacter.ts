import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

/**
 * Auto-rigs a static character mesh onto the Mixamo skeleton of the reference soldier so it can
 * play the same animations.
 *
 * 1. The reference skeleton is posed like the target (arms lowered from T-pose to an A-pose).
 * 2. Each target vertex takes the blended skin weights of the nearest posed reference vertices.
 * 3. The target is bound to the skeleton in that pose.
 *
 * The result is a cloned reference scene whose visible mesh is the target character.
 */

import type { CharacterSkin } from '../../lib/skins';

export type { CharacterSkin };

export const SKIN_URLS: Record<CharacterSkin, string> = {
  atacante: '/assets/models/char_atacante.glb',
  defensor: '/assets/models/char_defensor.glb',
  neutro: '/assets/models/char_neutro.glb',
};

/** Height (m) the reference soldier is authored at; targets are scaled to match. */
const REFERENCE_HEIGHT = 1.83;
/** How far the T-pose arms are lowered to match the targets' relaxed A-pose. */
const ARM_DROP = THREE.MathUtils.degToRad(70);
const NEIGHBOURS = 4;

interface Rigged {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  boneNames: string[];
  fit?: ArmFit;
  arms?: THREE.BufferGeometry;
}

const cache = new Map<string, Rigged>();

function lowerArm(bone: THREE.Bone, angle: number) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle);
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(q);
  const parent = (bone.parent as THREE.Object3D).getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parent.invert().multiply(world));
  bone.updateWorldMatrix(true, true);
}

/** Rotates an upper arm so the shoulder→hand chain points along `dir` (world space). */
function aimArm(arm: THREE.Bone, hand: THREE.Bone, dir: THREE.Vector3) {
  const s = arm.getWorldPosition(new THREE.Vector3());
  const current = hand.getWorldPosition(new THREE.Vector3()).sub(s).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(current, dir.clone().normalize());
  const world = arm.getWorldQuaternion(new THREE.Quaternion()).premultiply(q);
  const parent = (arm.parent as THREE.Object3D).getWorldQuaternion(new THREE.Quaternion());
  arm.quaternion.copy(parent.invert().multiply(world));
  arm.updateWorldMatrix(true, true);
}

interface ArmFit { left: THREE.Vector3; right: THREE.Vector3 }

/**
 * Puts the reference skeleton in the pose the target mesh was modelled in: arms lowered from the
 * T-pose to an A-pose, aimed at the target's own arms when they were found.
 */
function poseReference(root: THREE.Object3D, fit?: ArmFit) {
  root.updateWorldMatrix(true, true);
  const bone = (n: string) => root.getObjectByName(`mixamorig${n}`) as THREE.Bone;
  const left = bone('LeftArm');
  const right = bone('RightArm');
  const lp = left.getWorldPosition(new THREE.Vector3());
  // Rotate each arm toward the floor around the forward axis.
  lowerArm(left, lp.x > 0 ? -ARM_DROP : ARM_DROP);
  lowerArm(right, lp.x > 0 ? ARM_DROP : -ARM_DROP);
  if (fit) aimArms(root, fit);
  root.updateWorldMatrix(true, true);
}

function aimArms(root: THREE.Object3D, fit: ArmFit) {
  const bone = (n: string) => root.getObjectByName(`mixamorig${n}`) as THREE.Bone;
  aimArm(bone('LeftArm'), bone('LeftHand'), fit.left);
  aimArm(bone('RightArm'), bone('RightHand'), fit.right);
  root.updateWorldMatrix(true, true);
}

/**
 * Finds where the target's arms hang: the direction from each shoulder joint to the centre of
 * the vertices outside the torso at forearm height.
 */
function fitArms(root: THREE.Object3D, geometry: THREE.BufferGeometry): ArmFit | undefined {
  root.updateWorldMatrix(true, true);
  const bone = (n: string) => root.getObjectByName(`mixamorig${n}`) as THREE.Bone;
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const result: Partial<ArmFit> = {};
  for (const side of ['left', 'right'] as const) {
    const shoulder = bone(side === 'left' ? 'LeftArm' : 'RightArm').getWorldPosition(new THREE.Vector3());
    const sign = Math.sign(shoulder.x) || 1;
    const minX = Math.abs(shoulder.x) + 0.05;
    // Forearm band: below the elbow, above the hands (which can be lost among coat flaps).
    const top = shoulder.y - 0.33;
    const bottom = shoulder.y - 0.48;
    const hand = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) * sign, y = pos.getY(i);
      if (x > minX && y < top && y > bottom) {
        hand.x += pos.getX(i);
        hand.y += y;
        hand.z += pos.getZ(i);
        n++;
      }
    }
    if (n < 4) return undefined;
    hand.divideScalar(n);
    // The band centre lies on the shoulder→hand line, so aim along it.
    const dir = hand.sub(shoulder).normalize();
    // Reject anything that is not an arm hanging down and out (e.g. a cape caught by the test).
    if (dir.y > -0.5 || dir.x * sign < 0) return undefined;
    result[side] = dir;
  }
  return result as ArmFit;
}

/** Simple uniform grid for nearest-neighbour lookups. */
class Grid {
  private cells = new Map<string, number[]>();
  constructor(private points: Float32Array, private size: number) {
    for (let i = 0; i < points.length / 3; i++) {
      const key = this.key(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]);
      const cell = this.cells.get(key);
      if (cell) cell.push(i);
      else this.cells.set(key, [i]);
    }
  }
  private key(x: number, y: number, z: number) {
    return `${Math.floor(x / this.size)},${Math.floor(y / this.size)},${Math.floor(z / this.size)}`;
  }
  nearest(x: number, y: number, z: number, k: number): { index: number; d2: number }[] {
    const cx = Math.floor(x / this.size), cy = Math.floor(y / this.size), cz = Math.floor(z / this.size);
    for (let r = 1; r < 12; r++) {
      const found: { index: number; d2: number }[] = [];
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let l = -r; l <= r; l++) {
        const cell = this.cells.get(`${cx + i},${cy + j},${cz + l}`);
        if (!cell) continue;
        for (const idx of cell) {
          const dx = this.points[idx * 3] - x, dy = this.points[idx * 3 + 1] - y, dz = this.points[idx * 3 + 2] - z;
          found.push({ index: idx, d2: dx * dx + dy * dy + dz * dz });
        }
      }
      if (found.length >= k) {
        found.sort((a, b) => a.d2 - b.d2);
        return found.slice(0, k);
      }
    }
    return [];
  }
}

function buildRig(reference: THREE.Object3D, target: THREE.Object3D): Rigged {
  // Target geometry, scaled to the reference height and standing on y = 0.
  let targetMesh: THREE.Mesh | null = null;
  target.traverse(o => {
    if ((o as THREE.Mesh).isMesh && !targetMesh) targetMesh = o as THREE.Mesh;
  });
  if (!targetMesh) throw new Error('Character has no mesh');
  const tm = targetMesh as THREE.Mesh;
  tm.updateWorldMatrix(true, false);
  const geometry = tm.geometry.clone();
  geometry.applyMatrix4(tm.matrixWorld);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const scale = REFERENCE_HEIGHT / (box.max.y - box.min.y);
  geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  geometry.scale(scale, scale, scale);
  geometry.computeVertexNormals();

  const ref = cloneSkinned(reference);
  ref.position.set(0, 0, 0);
  ref.rotation.set(0, 0, 0);
  ref.scale.set(1, 1, 1);
  poseReference(ref);
  const fit = fitArms(ref, geometry);
  if (fit) aimArms(ref, fit);

  let refMesh: THREE.SkinnedMesh | null = null;
  ref.traverse(o => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh && (!refMesh || m.geometry.attributes.position.count > refMesh.geometry.attributes.position.count)) refMesh = m;
  });
  if (!refMesh) throw new Error('Reference has no skinned mesh');
  const rm = refMesh as THREE.SkinnedMesh;
  rm.skeleton.update();
  rm.updateWorldMatrix(true, false);

  // Posed reference vertex positions (CPU skinning) in world space.
  const refCount = rm.geometry.attributes.position.count;
  const refPos = new Float32Array(refCount * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < refCount; i++) {
    rm.getVertexPosition(i, v);
    refPos.set([v.x, v.y, v.z], i * 3);
  }
  const refIndex = rm.geometry.attributes.skinIndex as THREE.BufferAttribute;
  const refWeight = rm.geometry.attributes.skinWeight as THREE.BufferAttribute;

  // Transfer skin weights from the nearest posed reference vertices.
  const grid = new Grid(refPos, 0.06);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const acc = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const near = grid.nearest(pos.getX(i), pos.getY(i), pos.getZ(i), NEIGHBOURS);
    acc.clear();
    for (const n of near) {
      const w = 1 / (Math.sqrt(n.d2) + 1e-4);
      for (let c = 0; c < 4; c++) {
        const bw = refWeight.getComponent(n.index, c);
        if (bw > 0) {
          const bi = refIndex.getComponent(n.index, c);
          acc.set(bi, (acc.get(bi) ?? 0) + bw * w);
        }
      }
    }
    const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = top.reduce((s, [, w]) => s + w, 0) || 1;
    top.forEach(([bi, w], c) => {
      skinIndex[i * 4 + c] = bi;
      skinWeight[i * 4 + c] = w / total;
    });
  }
  confineArmWeights(ref, rm.skeleton.bones, geometry, skinIndex, skinWeight);
  cutArmBridges(ref, rm.skeleton.bones, geometry, skinIndex, skinWeight);
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));

  // glTF defaults to fully metallic when unspecified; these are cloth and leather.
  const src = (Array.isArray(tm.material) ? tm.material[0] : tm.material) as THREE.MeshStandardMaterial;
  // Double-sided: where the mesh was cut between hand and body, the inside shows instead of a hole.
  const material = new THREE.MeshStandardMaterial({ map: src.map ?? null, metalness: 0.05, roughness: 0.82, side: THREE.DoubleSide });
  if (material.map) material.map.colorSpace = THREE.SRGBColorSpace;

  return { geometry, material, boneNames: rm.skeleton.bones.map(b => b.name), fit };
}

/**
 * Returns a clone of `reference` (with its skeleton) where the visible mesh is the target
 * character bound in the reference's A-pose. Weights are computed once per skin and cached.
 */
/** Keeps only the triangles driven by the forearm, hand and finger bones (the upper arms would sit right at the camera). */
function armsGeometry(rig: Rigged): THREE.BufferGeometry {
  if (rig.arms) return rig.arms;
  const isArm = rig.boneNames.map(n => /(Left|Right)(ForeArm|Hand)/.test(n));
  const g = rig.geometry;
  const si = g.attributes.skinIndex as THREE.BufferAttribute;
  const sw = g.attributes.skinWeight as THREE.BufferAttribute;
  const armWeight = (v: number) => {
    let w = 0;
    for (let c = 0; c < 4; c++) if (isArm[si.getComponent(v, c)]) w += sw.getComponent(v, c);
    return w;
  };
  const index = g.index ? Array.from(g.index.array as ArrayLike<number>) : Array.from({ length: g.attributes.position.count }, (_, i) => i);
  const kept: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    if (armWeight(a) > 0.5 && armWeight(b) > 0.5 && armWeight(c) > 0.5) kept.push(a, b, c);
  }
  const arms = g.clone();
  arms.setIndex(kept);
  rig.arms = arms;
  return arms;
}

function segmentDistance(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  const ab = b.clone().sub(a);
  const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-8), 0, 1);
  return p.distanceTo(a.clone().addScaledVector(ab, t));
}

/**
 * Nearest-vertex transfer lets coat panels and belts next to the hands pick up arm weights, which
 * then stretch when the arms lift a weapon. Arm weights fade out with distance from the arm bones
 * and are handed to the torso.
 */
function confineArmWeights(root: THREE.Object3D, bones: THREE.Bone[], geometry: THREE.BufferGeometry, skinIndex: Uint16Array, skinWeight: Float32Array) {
  root.updateWorldMatrix(true, true);
  const at = (n: string) => (root.getObjectByName(`mixamorig${n}`) as THREE.Bone).getWorldPosition(new THREE.Vector3());
  const chain = (side: string) => {
    const s = at(`${side}Arm`), e = at(`${side}ForeArm`), h = at(`${side}Hand`);
    const tip = h.clone().addScaledVector(h.clone().sub(e).normalize(), 0.2);
    return [[s, e], [e, h], [h, tip]] as [THREE.Vector3, THREE.Vector3][];
  };
  const segments = [...chain('Left'), ...chain('Right')];
  const isArm = bones.map(b => /(Left|Right)(Arm|ForeArm|Hand)/.test(b.name));
  const hips = bones.findIndex(b => b.name === 'mixamorigHips');
  const spine = bones.findIndex(b => b.name === 'mixamorigSpine1');
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let arm = 0;
    for (let c = 0; c < 4; c++) if (isArm[skinIndex[i * 4 + c]]) arm += skinWeight[i * 4 + c];
    if (arm < 1e-4) continue;
    p.fromBufferAttribute(pos, i);
    const d = Math.min(...segments.map(([a, b]) => segmentDistance(p, a, b)));
    const keep = THREE.MathUtils.clamp((0.12 - d) / 0.04, 0, 1);
    if (keep >= 1) continue;
    let removed = 0;
    for (let c = 0; c < 4; c++) {
      if (!isArm[skinIndex[i * 4 + c]]) continue;
      removed += skinWeight[i * 4 + c] * (1 - keep);
      skinWeight[i * 4 + c] *= keep;
    }
    const rest = 1 - arm;
    if (rest > 1e-3) {
      // Give it to the vertex's own torso/leg influences.
      for (let c = 0; c < 4; c++) if (!isArm[skinIndex[i * 4 + c]]) skinWeight[i * 4 + c] += removed * (skinWeight[i * 4 + c] / rest);
    } else {
      // Only arm influences: reuse the weakest slot for the torso.
      let slot = 0;
      for (let c = 1; c < 4; c++) if (skinWeight[i * 4 + c] < skinWeight[i * 4 + slot]) slot = c;
      skinIndex[i * 4 + slot] = p.y > 1.05 ? spine : hips;
      skinWeight[i * 4 + slot] += removed;
    }
  }
}

/**
 * Some characters are modelled with the hands touching the coat, fusing the two surfaces. Below the
 * armpit, forearm/hand vertices are made to follow only the arm and body vertices only the body
 * (blended weights there stretch into long sheets when the arm lifts a weapon), and the triangles
 * joining a hand to the body are dropped: at rest they are hidden against the body anyway. The
 * upper arm keeps its blended seam with the torso so no hole opens under the arm.
 */
function cutArmBridges(root: THREE.Object3D, bones: THREE.Bone[], geometry: THREE.BufferGeometry, skinIndex: Uint16Array, skinWeight: Float32Array) {
  const upper = bones.map(b => /(Left|Right)Arm$/.test(b.name));
  const lower = bones.map(b => /(Left|Right)(ForeArm|Hand)/.test(b.name));
  const hips = bones.findIndex(b => b.name === 'mixamorigHips');
  const spine = bones.findIndex(b => b.name === 'mixamorigSpine1');
  const shoulderY = (root.getObjectByName('mixamorigLeftArm') as THREE.Bone).getWorldPosition(new THREE.Vector3()).y;
  const cutY = shoulderY - 0.18;
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  // 0 body, 1 forearm/hand, 2 upper arm.
  const kind = new Uint8Array(pos.count);
  const keepOnly = (i: number, keep: (bone: number) => boolean) => {
    let total = 0;
    for (let c = 0; c < 4; c++) {
      const k = i * 4 + c;
      if (!keep(skinIndex[k])) skinWeight[k] = 0;
      total += skinWeight[k];
    }
    if (total > 1e-4) {
      for (let c = 0; c < 4; c++) skinWeight[i * 4 + c] /= total;
    } else {
      skinIndex[i * 4] = pos.getY(i) > 1.05 ? spine : hips;
      skinWeight[i * 4] = 1;
    }
  };
  for (let i = 0; i < pos.count; i++) {
    let up = 0, low = 0;
    for (let c = 0; c < 4; c++) {
      const bone = skinIndex[i * 4 + c], w = skinWeight[i * 4 + c];
      if (upper[bone]) up += w;
      if (lower[bone]) low += w;
    }
    kind[i] = low >= 0.5 ? 1 : up + low >= 0.5 ? 2 : 0;
    if (pos.getY(i) >= cutY) continue;
    if (kind[i] === 1 && low < 1 - 1e-4 && up + low < 1 - 1e-4) keepOnly(i, b => upper[b] || lower[b]);
    else if (kind[i] === 0 && low > 1e-4) keepOnly(i, b => !lower[b]);
  }
  const index = geometry.index ? Array.from(geometry.index.array as ArrayLike<number>) : Array.from({ length: pos.count }, (_, i) => i);
  const kept: number[] = [];
  const touched = new Uint8Array(pos.count);
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    const handToBody = tri.some(v => kind[v] === 1) && tri.some(v => kind[v] === 0);
    const low = tri.some(v => pos.getY(v) < cutY);
    if (handToBody && low) tri.forEach(v => (touched[v] = 1));
    else kept.push(...tri);
  }
  geometry.setIndex(dropSmallIslands(pos, kept, touched));
}

/**
 * The cut can leave small islands behind, e.g. fingertips that touched the coat stuck on the hip,
 * or a scrap of coat following the hand. Removes the pieces next to the cut that are small.
 * Vertices are welded by position first, since UV seams split the mesh into separate vertices.
 */
function dropSmallIslands(pos: THREE.BufferAttribute, index: number[], touched: Uint8Array, maxTriangles = 80): number[] {
  const weld = new Map<string, number>();
  const id = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    let w = weld.get(key);
    if (w === undefined) {
      w = weld.size;
      weld.set(key, w);
    }
    id[i] = w;
  }
  const parent = Array.from({ length: weld.size }, (_, i) => i);
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  for (let t = 0; t < index.length; t += 3) {
    const a = find(id[index[t]]);
    parent[find(id[index[t + 1]])] = a;
    parent[find(id[index[t + 2]])] = a;
  }
  const touchedWeld = new Set<number>();
  touched.forEach((v, i) => v && touchedWeld.add(id[i]));
  const size = new Map<number, number>();
  const nearCut = new Set<number>();
  for (let t = 0; t < index.length; t += 3) {
    const root = find(id[index[t]]);
    size.set(root, (size.get(root) ?? 0) + 1);
    if ([0, 1, 2].some(c => touchedWeld.has(id[index[t + c]]))) nearCut.add(root);
  }
  const result: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const root = find(id[index[t]]);
    if (nearCut.has(root) && (size.get(root) ?? 0) <= maxTriangles) continue;
    result.push(index[t], index[t + 1], index[t + 2]);
  }
  return result;
}

function getRig(skin: CharacterSkin, reference: THREE.Object3D, target: THREE.Object3D) {
  let rig = cache.get(skin);
  if (!rig) {
    rig = buildRig(reference, target);
    cache.set(skin, rig);
  }
  return rig;
}

/**
 * Same as {@link riggedCharacter} but only the arms and hands are visible: used for the
 * first-person view so the player sees their own character's sleeves and gloves.
 */
export function riggedArms(skin: CharacterSkin, reference: THREE.Object3D, target: THREE.Object3D): THREE.Object3D {
  const rig = getRig(skin, reference, target);
  return assemble(skin, reference, armsGeometry(rig), rig.material, 'arms', rig.fit);
}

export function riggedCharacter(skin: CharacterSkin, reference: THREE.Object3D, target: THREE.Object3D): THREE.Object3D {
  const rig = getRig(skin, reference, target);
  return assemble(skin, reference, rig.geometry, rig.material, 'body', rig.fit);
}

function assemble(skin: CharacterSkin, reference: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, part: string, fit?: ArmFit) {
  const model = cloneSkinned(reference);
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.set(1, 1, 1);
  poseReference(model, fit);

  // Use the skeleton of the body mesh (the one weights were transferred from).
  let body: THREE.SkinnedMesh | null = null;
  const toRemove: THREE.Object3D[] = [];
  model.traverse(o => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) {
      toRemove.push(m);
      if (!body || m.geometry.attributes.position.count > body.geometry.attributes.position.count) body = m;
    }
  });
  const skeleton = (body as unknown as THREE.SkinnedMesh).skeleton;
  toRemove.forEach(m => m.parent?.remove(m));
  // Skeleton.clone() shares the inverse matrices with the source, so copy them before
  // recomputing; otherwise the cached reference skeleton would be corrupted.
  const sk = new THREE.Skeleton(skeleton.bones, skeleton.boneInverses.map(m => m.clone()));
  sk.calculateInverses();

  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = `character_${skin}_${part}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  model.add(mesh);
  model.updateWorldMatrix(true, true);
  mesh.bind(sk, new THREE.Matrix4());
  return model;
}
