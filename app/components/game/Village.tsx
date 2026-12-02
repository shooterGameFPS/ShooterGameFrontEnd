'use client';

import { useGLTF } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { QUALITY, type GraphicsQuality } from '../../lib/settings';
import type { Box, GameMap } from '../../lib/types';
import { ALL_TEXTURE_URLS, PBR_SETS, modelUrl, pbrMaterial, type PbrKey } from './materials';
import { buildVillage, type SurfaceKey } from './villageGeometry';

const KEYS = Object.keys(PBR_SETS) as PbrKey[];

const plain: Record<'glass' | 'iron' | 'shadow', THREE.Material> = {
  glass: new THREE.MeshStandardMaterial({ color: '#1a2228', roughness: 0.08, metalness: 0.9, envMapIntensity: 1.4 }),
  iron: new THREE.MeshStandardMaterial({ color: '#2c2c2c', roughness: 0.6, metalness: 0.8 }),
  shadow: new THREE.MeshStandardMaterial({ color: '#0b0b0b', roughness: 1, metalness: 0 }),
};

function usePbr(quality: GraphicsQuality) {
  const textures = useLoader(THREE.TextureLoader, ALL_TEXTURE_URLS);
  const anisotropy = QUALITY[quality].anisotropy;
  return useMemo(() => {
    const out = {} as Record<PbrKey, THREE.MeshStandardMaterial>;
    KEYS.forEach((key, i) => {
      out[key] = pbrMaterial(key, textures.slice(i * 3, i * 3 + 3), anisotropy);
    });
    return out;
  }, [textures, anisotropy]);
}

/** A glTF prop placed on the floor; `fit` scales it to a target height (or exact box). */
function Prop({ id, x, y = 0, z, yaw = 0, height, box }: {
  id: string; x: number; y?: number; z: number; yaw?: number; height?: number; box?: Box;
}) {
  const { scene } = useGLTF(modelUrl(id), false, true);
  const object = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse(o => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const bounds = new THREE.Box3().setFromObject(clone);
    const size = bounds.getSize(new THREE.Vector3());
    const wrapper = new THREE.Group();
    clone.position.set(-(bounds.min.x + bounds.max.x) / 2, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
    wrapper.add(clone);
    if (box) {
      // Crates are boxes: stretch them to exactly match the collision volume.
      const sx = (box.maxX - box.minX) / size.x, sy = (box.maxY - box.minY) / size.y, sz = (box.maxZ - box.minZ) / size.z;
      wrapper.scale.set(sx, sy, sz);
    } else if (height) {
      wrapper.scale.setScalar(height / Math.max(0.001, size.y));
    }
    return wrapper;
  }, [scene, box, height]);
  return <primitive object={object} position={[x, y, z]} rotation={[0, yaw, 0]} />;
}

/** Small decorations without collision: foliage, lanterns, buckets and the town gates. */
const DECOR: { id: string; x: number; z: number; y?: number; yaw?: number; h: number; foliage?: boolean }[] = [
  { id: 'large_castle_door', x: 0, z: 28.97, yaw: Math.PI, h: 4.6 },
  { id: 'large_castle_door', x: 0, z: -28.97, yaw: 0, h: 4.6 },
  { id: 'ammo_box', x: -10, z: 8, y: 1.2, yaw: 0.4, h: 0.28 },
  { id: 'ammo_box', x: 22, z: -10, y: 1.2, yaw: -0.3, h: 0.28 },
  { id: 'wooden_lantern_01', x: 17.2, z: 12.2, y: 0.8, h: 0.42 },
  { id: 'wooden_lantern_01', x: 8, z: -4, y: 1.2, h: 0.42 },
  { id: 'wooden_bucket_01', x: -13.3, z: 16.6, h: 0.38 },
  { id: 'wooden_bucket_01', x: 27.4, z: -3.6, h: 0.38 },
  { id: 'shrub_03', x: -28.3, z: 22, h: 1.1, foliage: true },
  { id: 'shrub_03', x: 28.4, z: 23.6, h: 1.0, foliage: true },
  { id: 'shrub_03', x: 28.4, z: -27.8, h: 1.2, foliage: true },
  { id: 'shrub_03', x: -16.3, z: 5.6, h: 0.9, foliage: true },
  { id: 'fern_02', x: -28.4, z: 4.2, h: 0.6, foliage: true },
  { id: 'fern_02', x: 11.2, z: -14.8, h: 0.55, foliage: true },
  { id: 'fern_02', x: 23.9, z: 8.6, h: 0.6, foliage: true },
  { id: 'fern_02', x: -22.4, z: 2.6, h: 0.5, foliage: true },
  { id: 'fern_02', x: 5.2, z: 9.6, h: 0.55, foliage: true },
];

export default function Village({ map, quality }: { map: GameMap; quality: GraphicsQuality }) {
  const pbr = usePbr(quality);
  const built = useMemo(() => buildVillage(map), [map]);
  const q = QUALITY[quality];

  const rubble = useMemo(() => {
    const mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), pbr.plinth, built.rubble.length);
    const m = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    built.rubble.forEach((r, i) => {
      quat.setFromEuler(new THREE.Euler(r.r, r.r * 1.7, r.r * 0.6));
      m.compose(new THREE.Vector3(r.x, r.s * 0.55, r.z), quat, new THREE.Vector3(r.s * 1.3, r.s, r.s * 1.1));
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }, [built, pbr]);

  useEffect(() => () => {
    built.geometries.forEach(g => g.dispose());
  }, [built]);

  const lamps = built.props.filter(p => p.model === 'street_lamp_01');

  return (
    <group>
      {Array.from(built.geometries.entries()).map(([key, geometry]) => (
        <mesh
          key={key}
          geometry={geometry}
          material={key in plain ? plain[key as keyof typeof plain] : pbr[key as Exclude<SurfaceKey, 'glass' | 'iron' | 'shadow'>]}
          castShadow={key !== 'street' && key !== 'square'}
          receiveShadow
        />
      ))}
      <primitive object={rubble} />
      {built.crates.map((b, i) => (
        <Prop key={`crate-${i}`} id={i % 2 === 0 ? 'wooden_crate_01' : 'wooden_crate_02'} box={b}
          x={(b.minX + b.maxX) / 2} z={(b.minZ + b.maxZ) / 2} yaw={0} />
      ))}
      {built.props.map((p, i) => (
        <Prop key={`prop-${i}`} id={p.model} height={p.box.maxY - p.box.minY}
          x={(p.box.minX + p.box.maxX) / 2} z={(p.box.minZ + p.box.maxZ) / 2} yaw={p.yaw} />
      ))}
      {DECOR.filter(d => q.foliage || !d.foliage).map((d, i) => (
        <Prop key={`decor-${i}`} id={d.id} x={d.x} y={d.y ?? 0} z={d.z} yaw={d.yaw ?? (i * 1.37) % (Math.PI * 2)} height={d.h} />
      ))}
      {q.lamps && lamps.map((l, i) => (
        <pointLight key={`lamp-${i}`} position={[(l.box.minX + l.box.maxX) / 2, l.box.maxY - 0.35, (l.box.minZ + l.box.maxZ) / 2]}
          color="#ffb46b" intensity={9} distance={11} decay={2} />
      ))}
    </group>
  );
}

export function preloadVillageModels(ids: readonly string[]) {
  ids.forEach(id => useGLTF.preload(modelUrl(id), false, true));
}
