import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';

/**
 * Weapon models (generated in Tripo, converted with tools/weapons): real scale, in weapon space —
 * metres, barrel along -Z, up +Y, origin at the trigger on the bore axis.
 */

export interface GunSpec {
  group: THREE.Group;
  /** Bullet origin for flashes and tracers. */
  muzzle: THREE.Vector3;
  /** Where the right hand holds the grip (palm centre). */
  rightHand: THREE.Vector3;
  /** Where the left hand supports the weapon (handguard, or wrapped over the pistol grip). */
  leftHand: THREE.Vector3 | null;
  /** Ejection port, for spent casings. */
  ejection: THREE.Vector3;
  /** Height of the sight line above the origin, for aiming down sights. */
  sightHeight: number;
  /** Distance of the rear sight behind the origin (positive = toward the stock). */
  sightBack: number;
  /** Where the stock starts (z, behind the origin): hidden behind the cheek while aiming. */
  stockZ: number | null;
}

type ModelSpec = Omit<GunSpec, 'group'> & { url: string };

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Points measured on each model (see tools/weapons/README.md). */
const MODELS: Record<string, ModelSpec> = {
  AK47: {
    url: '/assets/models/weapons/ak47.glb',
    muzzle: V(0, 0.0026, -0.528), rightHand: V(0, -0.0748, 0.0528), leftHand: V(0, -0.0308, -0.264),
    ejection: V(0.02, 0.0044, -0.1144), sightHeight: 0.0528, sightBack: -0.1584, stockZ: 0.088,
  },
  M4A1S: {
    url: '/assets/models/weapons/m4a1s.glb',
    muzzle: V(0, 0, -0.7106), rightHand: V(0, -0.0836, 0.0494), leftHand: V(0, -0.0361, -0.2356),
    ejection: V(0.02, -0.0171, -0.0741), sightHeight: 0.0798, sightBack: 0.0475, stockZ: 0.1064,
  },
  AWP: {
    url: '/assets/models/weapons/awp.glb',
    muzzle: V(0, 0.0011, -0.7854), rightHand: V(0, -0.0874, 0.0874), leftHand: V(0, -0.046, -0.3255),
    ejection: V(0.02, 0.0115, -0.0449), sightHeight: 0.069, sightBack: 0.0655, stockZ: 0.1345,
  },
  UMP45: {
    url: '/assets/models/weapons/ump45.glb',
    muzzle: V(0, 0, -0.4277), rightHand: V(0, -0.1122, 0.0592), leftHand: V(0, -0.036, -0.2237),
    ejection: V(0.02, -0.0156, -0.0388), sightHeight: 0.0578, sightBack: 0.0503, stockZ: 0.1129,
  },
  NOVA: {
    url: '/assets/models/weapons/nova.glb',
    muzzle: V(0, -0.003, -0.644), rightHand: V(0, -0.093, 0.093), leftHand: V(0, -0.05, -0.274),
    ejection: V(0.02, -0.02, -0.074), sightHeight: 0.018, sightBack: -0.044, stockZ: 0.136,
  },
  GLOCK: {
    url: '/assets/models/weapons/glock.glb',
    muzzle: V(0, 0, -0.095), rightHand: V(0, -0.04, 0.0538), leftHand: V(-0.025, -0.05, 0.0488),
    ejection: V(0.02, 0.005, 0.0277), sightHeight: 0.014, sightBack: 0.0709, stockZ: null,
  },
  USP: {
    url: '/assets/models/weapons/usp.glb',
    muzzle: V(0, 0, -0.1865), rightHand: V(0, -0.0516, 0.0542), leftHand: V(-0.025, -0.0616, 0.0492),
    ejection: V(0.02, 0.0061, 0.0107), sightHeight: 0.02, sightBack: 0.076, stockZ: null,
  },
  DEAGLE: {
    url: '/assets/models/weapons/deagle.glb',
    muzzle: V(0, 0, -0.1382), rightHand: V(0, -0.0794, 0.0729), leftHand: V(-0.025, -0.0894, 0.0679),
    ejection: V(0.02, 0.0043, 0.0443), sightHeight: 0.0151, sightBack: 0.0969, stockZ: null,
  },
  KNIFE: {
    url: '/assets/models/weapons/knife.glb',
    muzzle: V(0, 0.0075, -0.177), rightHand: V(0, 0, 0.063), leftHand: null,
    ejection: V(0.02, 0, -0.027), sightHeight: 0.0057, sightBack: -0.027, stockZ: null,
  },
};

const DEFAULT = 'GLOCK';

/** A fresh instance of the given weapon (shared geometry and materials). Suspends while loading. */
export function useGun(id: string | null | undefined): GunSpec {
  const spec = MODELS[id ?? DEFAULT] ?? MODELS[DEFAULT];
  const gltf = useGLTF(spec.url, false, true);
  return useMemo(() => {
    const group = new THREE.Group();
    const model = gltf.scene.clone(true);
    model.traverse(o => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    group.add(model);
    return {
      group,
      muzzle: spec.muzzle.clone(),
      rightHand: spec.rightHand.clone(),
      leftHand: spec.leftHand?.clone() ?? null,
      ejection: spec.ejection.clone(),
      sightHeight: spec.sightHeight,
      sightBack: spec.sightBack,
      stockZ: spec.stockZ,
    };
  }, [gltf, spec]);
}

Object.values(MODELS).forEach(m => useGLTF.preload(m.url, false, true));

export function isTwoHanded(id: string | null | undefined) {
  return id !== 'KNIFE' && id !== 'GLOCK' && id !== 'USP' && id !== 'DEAGLE';
}

let brass: THREE.MeshStandardMaterial | null = null;
/** Material of the spent casings. */
export function brassMaterial() {
  brass ??= new THREE.MeshStandardMaterial({ color: '#c9a043', metalness: 1, roughness: 0.28 });
  return brass;
}
