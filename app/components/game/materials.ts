import * as THREE from 'three';

/** PBR material sets (Poly Haven, CC0) used by the village. */
export const PBR_SETS = {
  stoneWall: 'old_stone_wall',
  plaster: 'rough_plaster_broken',
  plasterMossy: 'worn_mossy_plasterwall',
  townWall: 'castle_wall_varriation',
  plinth: 'medieval_blocks_02',
  roof: 'clay_roof_tiles_02',
  wood: 'weathered_planks',
  street: 'cobblestone_floor_04',
  square: 'cobblestone_floor_08',
} as const;

export type PbrKey = keyof typeof PBR_SETS;

export function pbrUrls(key: PbrKey) {
  const base = `/assets/textures/${PBR_SETS[key]}`;
  return [`${base}/diff.webp`, `${base}/nor.webp`, `${base}/arm.webp`];
}

export const ALL_TEXTURE_URLS = (Object.keys(PBR_SETS) as PbrKey[]).flatMap(pbrUrls);

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

/**
 * Builds a standard material from diffuse / normal / ARM (AO, roughness, metalness) maps.
 * Geometry UVs are already in world-scale tiles, so textures keep repeat = 1.
 */
export function pbrMaterial(key: PbrKey, textures: THREE.Texture[], anisotropy: number, tint?: THREE.ColorRepresentation) {
  const cacheKey = `${key}|${anisotropy}|${tint ?? ''}`;
  const cached = materialCache.get(cacheKey);
  if (cached) return cached;
  const [diff, nor, arm] = textures;
  for (const t of [diff, nor, arm]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    t.needsUpdate = true;
  }
  diff.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({
    map: diff,
    normalMap: nor,
    normalScale: new THREE.Vector2(1, 1),
    aoMap: arm,
    aoMapIntensity: 1,
    roughnessMap: arm,
    metalnessMap: arm,
    roughness: 1,
    metalness: 1,
    color: tint ?? '#ffffff',
  });
  materialCache.set(cacheKey, mat);
  return mat;
}

/** Model files (glTF, optimised) used for props. */
export const PROP_MODELS = [
  'wooden_crate_01', 'wooden_crate_02', 'Barrel_01', 'wine_barrel_01', 'wooden_barrels_01', 'wooden_military_crate',
  'ammo_box', 'street_lamp_01', 'wooden_lantern_01', 'large_castle_door', 'rock_moss_set_01', 'shrub_03', 'fern_02',
  'tree_stump_01', 'wooden_bucket_01', 'painted_wooden_bench', 'stone_fire_pit', 'wooden_picnic_table',
] as const;

export const modelUrl = (id: string) => `/assets/models/${id}.glb`;
