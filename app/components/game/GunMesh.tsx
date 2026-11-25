'use client';

import { forwardRef, useMemo } from 'react';
import * as THREE from 'three';

/**
 * Procedural weapon models built from primitives. The barrel points toward -Z and the
 * muzzle position is exposed through `muzzleOffset` so flashes and tracers line up.
 */

const metal = new THREE.MeshStandardMaterial({ color: '#4a4f56', roughness: 0.45, metalness: 0.25 });
const darkMetal = new THREE.MeshStandardMaterial({ color: '#3d4349', roughness: 0.55, metalness: 0.2 });
const wood = new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.7, metalness: 0.05 });
const olive = new THREE.MeshStandardMaterial({ color: '#56653f', roughness: 0.7, metalness: 0.1 });
const tan = new THREE.MeshStandardMaterial({ color: '#7d6a4c', roughness: 0.7, metalness: 0.1 });
const blade = new THREE.MeshStandardMaterial({ color: '#d4d8dd', roughness: 0.25, metalness: 0.4 });
const grip = new THREE.MeshStandardMaterial({ color: '#3b2f24', roughness: 0.9 });

type Part = { size: [number, number, number]; pos: [number, number, number]; rot?: [number, number, number]; mat: THREE.Material; cyl?: boolean };

const box = (size: Part['size'], pos: Part['pos'], mat: THREE.Material, rot?: Part['rot']): Part => ({ size, pos, mat, rot });
const cyl = (radius: number, length: number, pos: Part['pos'], mat: THREE.Material): Part => ({
  size: [radius, length, radius], pos, mat, rot: [Math.PI / 2, 0, 0], cyl: true,
});

function parts(weapon: string): Part[] {
  switch (weapon) {
    case 'AK47':
      return [
        box([0.06, 0.09, 0.42], [0, 0, 0], metal),
        box([0.065, 0.06, 0.26], [0, -0.005, -0.3], wood),
        cyl(0.013, 0.32, [0, 0.02, -0.5], darkMetal),
        box([0.05, 0.2, 0.07], [0, -0.13, -0.06], darkMetal, [0.35, 0, 0]),
        box([0.045, 0.12, 0.05], [0, -0.09, 0.12], wood, [-0.35, 0, 0]),
        box([0.05, 0.09, 0.24], [0, -0.02, 0.32], wood),
        box([0.012, 0.04, 0.012], [0, 0.065, -0.58], darkMetal),
      ];
    case 'M4A1S':
      return [
        box([0.06, 0.1, 0.4], [0, 0, 0], metal),
        box([0.07, 0.075, 0.26], [0, 0, -0.32], darkMetal),
        cyl(0.022, 0.3, [0, 0.005, -0.6], darkMetal),
        box([0.045, 0.16, 0.06], [0, -0.11, -0.05], darkMetal, [0.15, 0, 0]),
        box([0.045, 0.12, 0.05], [0, -0.09, 0.12], darkMetal, [-0.35, 0, 0]),
        box([0.05, 0.08, 0.22], [0, -0.02, 0.32], metal),
        box([0.03, 0.04, 0.1], [0, 0.075, -0.02], darkMetal),
      ];
    case 'AWP':
      return [
        box([0.065, 0.1, 0.5], [0, 0, 0], olive),
        cyl(0.017, 0.55, [0, 0.02, -0.5], darkMetal),
        cyl(0.03, 0.26, [0, 0.1, -0.02], darkMetal),
        box([0.045, 0.11, 0.06], [0, -0.07, -0.02], darkMetal),
        box([0.05, 0.13, 0.26], [0, -0.03, 0.33], olive),
        box([0.02, 0.02, 0.06], [0.045, 0.03, 0.07], metal),
      ];
    case 'UMP45':
      return [
        box([0.065, 0.1, 0.36], [0, 0, 0], darkMetal),
        cyl(0.016, 0.12, [0, 0.01, -0.24], metal),
        box([0.045, 0.16, 0.06], [0, -0.12, -0.06], darkMetal, [0.1, 0, 0]),
        box([0.045, 0.11, 0.05], [0, -0.09, 0.1], darkMetal, [-0.3, 0, 0]),
        box([0.03, 0.08, 0.2], [0, 0, 0.27], metal),
      ];
    case 'NOVA':
      return [
        box([0.06, 0.08, 0.3], [0, 0, 0.02], darkMetal),
        cyl(0.018, 0.55, [0, 0.025, -0.4], metal),
        cyl(0.024, 0.18, [0, -0.025, -0.3], tan),
        box([0.045, 0.11, 0.05], [0, -0.08, 0.13], darkMetal, [-0.35, 0, 0]),
        box([0.05, 0.1, 0.24], [0, -0.03, 0.3], darkMetal),
      ];
    case 'KNIFE':
      return [
        box([0.01, 0.035, 0.2], [0, 0.01, -0.12], blade),
        box([0.035, 0.012, 0.03], [0, 0, -0.015], metal),
        box([0.03, 0.035, 0.11], [0, 0, 0.05], grip),
      ];
    case 'DEAGLE':
      return [
        box([0.045, 0.06, 0.24], [0, 0, -0.02], metal),
        box([0.04, 0.12, 0.055], [0, -0.08, 0.07], darkMetal, [-0.25, 0, 0]),
        box([0.012, 0.015, 0.012], [0, 0.04, -0.13], darkMetal),
      ];
    case 'USP':
      return [
        box([0.04, 0.055, 0.2], [0, 0, 0], darkMetal),
        cyl(0.016, 0.12, [0, 0.005, -0.15], darkMetal),
        box([0.036, 0.11, 0.05], [0, -0.07, 0.06], darkMetal, [-0.25, 0, 0]),
      ];
    default: // GLOCK and fallback
      return [
        box([0.04, 0.055, 0.19], [0, 0, 0], tan),
        box([0.036, 0.11, 0.05], [0, -0.07, 0.055], darkMetal, [-0.25, 0, 0]),
      ];
  }
}

export function muzzleOffset(weapon: string | null | undefined): [number, number, number] {
  switch (weapon) {
    case 'AK47': return [0, 0.02, -0.67];
    case 'M4A1S': return [0, 0.005, -0.76];
    case 'AWP': return [0, 0.02, -0.78];
    case 'UMP45': return [0, 0.01, -0.31];
    case 'NOVA': return [0, 0.025, -0.68];
    case 'KNIFE': return [0, 0, -0.22];
    case 'USP': return [0, 0.005, -0.22];
    case 'DEAGLE': return [0, 0.01, -0.15];
    default: return [0, 0.01, -0.1];
  }
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);

const viewModelMaterials = new Map<THREE.Material, THREE.Material>();

/** Separate material instances for the first-person scene, which has its own lights. */
function viewModelMaterial(m: THREE.Material) {
  let clone = viewModelMaterials.get(m);
  if (!clone) {
    clone = m.clone();
    viewModelMaterials.set(m, clone);
  }
  return clone;
}

export const GunMesh = forwardRef<THREE.Group, { weapon: string | null | undefined; castShadow?: boolean; firstPerson?: boolean }>(
  function GunMesh({ weapon, castShadow = false, firstPerson = false }, ref) {
    const list = useMemo(() => {
      const base = parts(weapon ?? 'GLOCK');
      return firstPerson ? base.map(p => ({ ...p, mat: viewModelMaterial(p.mat) })) : base;
    }, [weapon, firstPerson]);
    return (
      <group ref={ref}>
        {list.map((p, i) => (
          <mesh
            key={i}
            geometry={p.cyl ? cylGeo : boxGeo}
            material={p.mat}
            position={p.pos}
            rotation={p.rot ?? [0, 0, 0]}
            scale={p.cyl ? [p.size[0], p.size[1], p.size[2]] : p.size}
            castShadow={castShadow}
          />
        ))}
      </group>
    );
  },
);
