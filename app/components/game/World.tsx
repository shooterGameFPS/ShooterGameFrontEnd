'use client';

import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import type { Box, GameMap } from '../../lib/types';

/** Box geometry whose UVs are scaled by world size so textures tile without stretching. */
function worldBox(w: number, h: number, d: number, scale: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let face = 0; face < 6; face++) {
    for (let i = 0; i < 4; i++) {
      const idx = face * 4 + i;
      uv.setXY(idx, uv.getX(idx) * dims[face][0] * scale, uv.getY(idx) * dims[face][1] * scale);
    }
  }
  return g;
}

function prepare(tex: THREE.Texture) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function Block({ box, material, scale }: { box: Box; material: THREE.Material; scale: number }) {
  const w = box.maxX - box.minX, h = box.maxY - box.minY, d = box.maxZ - box.minZ;
  const geometry = useMemo(() => worldBox(w, h, d, scale), [w, h, d, scale]);
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2]}
      castShadow
      receiveShadow
    />
  );
}

export default function World({ map }: { map: GameMap }) {
  const [wallTex, floorTex, crateTex] = useLoader(THREE.TextureLoader, [
    '/texturas/parede.jpg',
    '/texturas/chao.jpg',
    '/texturas/madeira.jpg',
  ]);

  const materials = useMemo(() => {
    prepare(wallTex);
    prepare(floorTex);
    prepare(crateTex);
    const floor = floorTex.clone();
    floor.repeat.set(map.size / 4, map.size / 4);
    floor.needsUpdate = true;
    return {
      // The source textures are dark, so the colour multiplier goes above 1 to brighten them.
      wall: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9, metalness: 0, color: new THREE.Color(2.3, 2.2, 2.05) }),
      crate: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.8, color: new THREE.Color(2.1, 1.9, 1.7) }),
      floor: new THREE.MeshStandardMaterial({ map: floor, roughness: 0.95, metalness: 0, color: '#c9c3b6' }),
    };
  }, [wallTex, floorTex, crateTex, map.size]);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow material={materials.floor}>
        <planeGeometry args={[map.size + 4, map.size + 4]} />
      </mesh>
      {map.boxes.map((b, i) => (
        <Block key={i} box={b} material={b.material === 'CRATE' ? materials.crate : materials.wall} scale={b.material === 'CRATE' ? 0.8 : 0.35} />
      ))}
    </group>
  );
}
