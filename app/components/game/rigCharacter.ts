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

export type CharacterSkin = 'atacante' | 'defensor' | 'neutro';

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
}

const cache = new Map<string, Rigged>();

function lowerArm(bone: THREE.Bone, angle: number) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle);
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(q);
  const parent = (bone.parent as THREE.Object3D).getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parent.invert().multiply(world));
  bone.updateWorldMatrix(true, true);
}

/** Puts the reference skeleton in the A-pose the target meshes were modelled in. */
function poseReference(root: THREE.Object3D) {
  root.updateWorldMatrix(true, true);
  const left = root.getObjectByName('mixamorigLeftArm') as THREE.Bone;
  const right = root.getObjectByName('mixamorigRightArm') as THREE.Bone;
  const lp = left.getWorldPosition(new THREE.Vector3());
  // Rotate each arm toward the floor around the forward axis.
  lowerArm(left, lp.x > 0 ? -ARM_DROP : ARM_DROP);
  lowerArm(right, lp.x > 0 ? ARM_DROP : -ARM_DROP);
  root.updateWorldMatrix(true, true);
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
  const ref = cloneSkinned(reference);
  ref.position.set(0, 0, 0);
  ref.rotation.set(0, 0, 0);
  ref.scale.set(1, 1, 1);
  poseReference(ref);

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
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));

  // glTF defaults to fully metallic when unspecified; these are cloth and leather.
  const src = (Array.isArray(tm.material) ? tm.material[0] : tm.material) as THREE.MeshStandardMaterial;
  const material = new THREE.MeshStandardMaterial({ map: src.map ?? null, metalness: 0.05, roughness: 0.82 });
  if (material.map) material.map.colorSpace = THREE.SRGBColorSpace;

  return { geometry, material };
}

/**
 * Returns a clone of `reference` (with its skeleton) where the visible mesh is the target
 * character bound in the reference's A-pose. Weights are computed once per skin and cached.
 */
export function riggedCharacter(skin: CharacterSkin, reference: THREE.Object3D, target: THREE.Object3D): THREE.Object3D {
  let rig = cache.get(skin);
  if (!rig) {
    rig = buildRig(reference, target);
    cache.set(skin, rig);
  }
  const model = cloneSkinned(reference);
  model.position.set(0, 0, 0);
  model.rotation.set(0, 0, 0);
  model.scale.set(1, 1, 1);
  poseReference(model);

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

  const mesh = new THREE.SkinnedMesh(rig.geometry, rig.material);
  mesh.name = `character_${skin}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  model.add(mesh);
  model.updateWorldMatrix(true, true);
  mesh.bind(sk, new THREE.Matrix4());
  return model;
}
