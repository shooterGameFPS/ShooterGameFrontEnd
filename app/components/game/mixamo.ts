import * as THREE from 'three';
import type { CharacterSkin } from '../../lib/skins';

/**
 * Characters rigged in Mixamo and their shared animation set (Mixamo "Rifle 8-Way Locomotion"
 * and "Pistol Handgun Locomotion" packs, converted to glTF, in place). Skins listed here use real
 * skinning and authored animations; the others fall back to the auto-rigged soldier.
 */
export const MIXAMO_URLS: Partial<Record<CharacterSkin, string>> = {
  atacante: '/assets/models/char_atacante_mx.glb',
  defensor: '/assets/models/char_defensor_mx.glb',
  neutro: '/assets/models/char_neutro_mx.glb',
};
export const ANIMS_URL = '/assets/models/anims_mixamo.glb';

export const hasMixamo = (skin: CharacterSkin) => !!MIXAMO_URLS[skin];

/** Directions of the 8-way clips, clockwise from forward (angle = atan2(right, forward)). */
export const DIRS8 = ['forward', 'forward_right', 'right', 'backward_right', 'backward', 'backward_left', 'left', 'forward_left'];

/** Travel speed (m/s) at which each gait's feet stay planted, measured from the clips' root motion. */
export const GAIT_SPEED = {
  walk: 2.085,
  run: 5.21,
  sprint: 7.82,
  walk_crouching: 2.21,
  pistolWalk: 2.885,
  pistolWalkBack: 1.586,
  pistolStrafe: 2.6,
  pistolRun: 5.36,
  pistolRunBack: 3.73,
};

export const DEATHS = ['rifle_death_front', 'rifle_death_back', 'rifle_death_right', 'rifle_death_head'];

/** Weights for blending the two clips around `angle` in a ring of evenly spaced directions. */
export function ringWeights(angle: number, count: number): [number, number, number] {
  const step = (Math.PI * 2) / count;
  let a = angle % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  const i = Math.floor(a / step) % count;
  const t = a / step - Math.floor(a / step);
  return [i, (i + 1) % count, t];
}

/**
 * Keeps only the triangles driven by forearm, hand and finger bones: the first-person arms.
 * The upper arms would sit right at the camera.
 */
export function forearmGeometry(mesh: THREE.SkinnedMesh): THREE.BufferGeometry {
  const isArm = mesh.skeleton.bones.map(b => /(Left|Right)(ForeArm|Hand)/.test(b.name));
  const g = mesh.geometry;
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
    if (armWeight(index[t]) > 0.5 && armWeight(index[t + 1]) > 0.5 && armWeight(index[t + 2]) > 0.5) kept.push(index[t], index[t + 1], index[t + 2]);
  }
  const arms = g.clone();
  arms.setIndex(kept);
  return arms;
}

/** A clip reduced to the finger tracks, used to give first-person hands a real grip. */
export function fingerClip(clip: THREE.AnimationClip): THREE.AnimationClip {
  return new THREE.AnimationClip(`${clip.name}_fingers`, clip.duration, clip.tracks.filter(t => /Hand(Thumb|Index|Middle|Ring|Pinky)/.test(t.name)));
}
