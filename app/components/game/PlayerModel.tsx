'use client';

import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { effects } from '../../lib/effects';
import type { Team } from '../../lib/types';
import { GunMesh, muzzleOffset } from './GunMesh';
import { BombMesh } from './Objectives';

export interface ModelState {
  anim: string;
  crouching: boolean;
  pitch: number;
  spawnProtected: boolean;
}

interface Props {
  id: string;
  name: string;
  team: Team;
  weapon: string | null;
  hasBomb: boolean;
  carryingFlag: Team | null;
  showName: boolean;
  /** Read every frame, so animation never waits for React. */
  getState: () => ModelState | null;
}

function colorFor(team: Team, id: string) {
  if (team === 'RED') return '#c2410c';
  if (team === 'BLUE') return '#1d4ed8';
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
  return `hsl(${Math.abs(hash) % 360}, 55%, 45%)`;
}

const lerp = THREE.MathUtils.lerp;

/**
 * Low-poly soldier. Dimensions match the server hitboxes: legs 0–0.65, torso 0.65–1.33,
 * head 1.33–1.72 standing; everything drops by ~0.3 when crouching.
 */
export default function PlayerModel({ id, name, team, weapon, hasBomb, carryingFlag, showName, getState }: Props) {
  const body = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null);
  const rightLeg = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Group>(null);
  const rightArm = useRef<THREE.Group>(null);
  const flash = useRef<THREE.Mesh>(null);
  const shield = useRef<THREE.Mesh>(null);
  const gunHolder = useRef<THREE.Group>(null);

  const materials = useMemo(() => {
    const color = colorFor(team, id);
    return {
      uniform: new THREE.MeshStandardMaterial({ color, roughness: 0.75 }),
      gear: new THREE.MeshStandardMaterial({ color: '#2f3437', roughness: 0.8 }),
      skin: new THREE.MeshStandardMaterial({ color: '#c99a76', roughness: 0.8 }),
      visor: new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.2, metalness: 0.6 }),
      boots: new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.9 }),
    };
  }, [team, id]);

  const muzzle = muzzleOffset(weapon);

  useFrame(({ clock }) => {
    const s = getState();
    if (!s || !body.current) return;
    const t = clock.elapsedTime;
    const crouch = s.crouching || s.anim === 'CROUCH' || s.anim === 'CROUCH_WALK';
    const moving = s.anim === 'WALK' || s.anim === 'RUN' || s.anim === 'CROUCH_WALK';
    const speed = s.anim === 'RUN' ? 13 : s.anim === 'CROUCH_WALK' ? 7 : 10;
    const swing = moving ? Math.sin(t * speed) * (s.anim === 'RUN' ? 0.75 : 0.5) : 0;
    const hip = crouch ? 0.4 : 0.65;
    const k = 0.25;

    body.current.position.y = lerp(body.current.position.y, hip - 0.65, k);
    if (leftLeg.current && rightLeg.current) {
      const bend = crouch ? -0.9 : 0;
      leftLeg.current.rotation.x = lerp(leftLeg.current.rotation.x, bend + swing, k);
      rightLeg.current.rotation.x = lerp(rightLeg.current.rotation.x, bend - swing, k);
    }
    if (torso.current) torso.current.rotation.x = lerp(torso.current.rotation.x, crouch ? 0.15 : s.anim === 'RUN' ? 0.1 : 0, k);
    if (head.current) head.current.rotation.x = lerp(head.current.rotation.x, s.pitch * 0.6, k);
    // Arms reach forward (-Z) to hold the weapon and follow the aim pitch
    if (rightArm.current) rightArm.current.rotation.x = lerp(rightArm.current.rotation.x, 1.35 + s.pitch * 0.9, k);
    if (leftArm.current) leftArm.current.rotation.x = lerp(leftArm.current.rotation.x, 1.25 + s.pitch * 0.9 + (moving ? swing * 0.1 : 0), k);
    // Keep the barrel level with the aim regardless of the arm angle
    if (gunHolder.current && rightArm.current) gunHolder.current.rotation.x = s.pitch - rightArm.current.rotation.x;
    if (s.anim === 'JUMP' && leftLeg.current && rightLeg.current) {
      leftLeg.current.rotation.x = lerp(leftLeg.current.rotation.x, -0.5, k);
      rightLeg.current.rotation.x = lerp(rightLeg.current.rotation.x, 0.3, k);
    }

    if (flash.current) {
      const since = performance.now() - (effects.muzzle.get(id) ?? -1e9);
      flash.current.visible = since < 60;
      flash.current.rotation.z = Math.random() * Math.PI;
    }
    if (shield.current) {
      shield.current.visible = s.spawnProtected;
      (shield.current.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(t * 8) * 0.05;
    }
  });

  return (
    <group>
      <group ref={body}>
        {/* Legs, pivot at the hip */}
        <group ref={leftLeg} position={[-0.14, 0.65, 0]}>
          <mesh position={[0, -0.28, 0]} material={materials.gear} castShadow>
            <boxGeometry args={[0.2, 0.56, 0.22]} />
          </mesh>
          <mesh position={[0, -0.6, -0.03]} material={materials.boots} castShadow>
            <boxGeometry args={[0.21, 0.1, 0.3]} />
          </mesh>
        </group>
        <group ref={rightLeg} position={[0.14, 0.65, 0]}>
          <mesh position={[0, -0.28, 0]} material={materials.gear} castShadow>
            <boxGeometry args={[0.2, 0.56, 0.22]} />
          </mesh>
          <mesh position={[0, -0.6, -0.03]} material={materials.boots} castShadow>
            <boxGeometry args={[0.21, 0.1, 0.3]} />
          </mesh>
        </group>

        <group ref={torso} position={[0, 0.65, 0]}>
          <mesh position={[0, 0.34, 0]} material={materials.uniform} castShadow>
            <boxGeometry args={[0.56, 0.68, 0.3]} />
          </mesh>
          {/* Vest */}
          <mesh position={[0, 0.38, -0.02]} material={materials.gear} castShadow>
            <boxGeometry args={[0.5, 0.46, 0.34]} />
          </mesh>
          {/* Backpack */}
          <mesh position={[0, 0.4, 0.22]} material={materials.gear} castShadow>
            <boxGeometry args={[0.38, 0.42, 0.14]} />
          </mesh>
          {hasBomb && (
            <group position={[0, 0.42, 0.32]} rotation={[Math.PI / 2, 0, 0]}>
              <BombMesh scale={0.7} />
            </group>
          )}
          {carryingFlag && (
            <group position={[0.18, 0.3, 0.3]} rotation={[0.25, 0, -0.2]}>
              <mesh position={[0, 0.6, 0]}>
                <cylinderGeometry args={[0.02, 0.02, 1.3]} />
                <meshStandardMaterial color="#9ca3af" metalness={0.6} />
              </mesh>
              <mesh position={[0, 1.05, 0.25]}>
                <boxGeometry args={[0.02, 0.38, 0.5]} />
                <meshStandardMaterial
                  color={carryingFlag === 'RED' ? '#ef4444' : '#3b82f6'}
                  emissive={carryingFlag === 'RED' ? '#ef4444' : '#3b82f6'}
                  emissiveIntensity={0.6}
                />
              </mesh>
            </group>
          )}

          {/* Head */}
          <group ref={head} position={[0, 0.69, 0]}>
            <mesh position={[0, 0.18, 0]} material={materials.skin} castShadow>
              <boxGeometry args={[0.3, 0.34, 0.3]} />
            </mesh>
            <mesh position={[0, 0.3, 0.01]} material={materials.uniform} castShadow>
              <boxGeometry args={[0.36, 0.14, 0.36]} />
            </mesh>
            <mesh position={[0, 0.2, -0.155]} material={materials.visor}>
              <boxGeometry args={[0.26, 0.08, 0.02]} />
            </mesh>
          </group>

          {/* Arms, pivot at the shoulders, rotated forward to hold the weapon */}
          <group ref={leftArm} position={[-0.34, 0.6, 0]} rotation={[1.25, -0.35, 0]}>
            <mesh position={[0, -0.27, 0]} material={materials.uniform} castShadow>
              <boxGeometry args={[0.15, 0.54, 0.15]} />
            </mesh>
          </group>
          <group ref={rightArm} position={[0.34, 0.6, 0]} rotation={[1.35, 0.15, 0]}>
            <mesh position={[0, -0.27, 0]} material={materials.uniform} castShadow>
              <boxGeometry args={[0.15, 0.54, 0.15]} />
            </mesh>
            <group ref={gunHolder} position={[0, -0.55, 0]} rotation={[-1.35, 0, 0]}>
              <group position={[-0.05, 0.02, -0.08]}>
                <GunMesh weapon={weapon} castShadow />
                <mesh ref={flash} position={muzzle} visible={false}>
                  <planeGeometry args={[0.25, 0.25]} />
                  <meshBasicMaterial color="#ffd27a" transparent opacity={0.9} side={THREE.DoubleSide} depthWrite={false} />
                </mesh>
              </group>
            </group>
          </group>
        </group>
      </group>
      <mesh ref={shield} position={[0, 0.9, 0]} visible={false}>
        <sphereGeometry args={[0.9, 16, 12]} />
        <meshBasicMaterial color="#fde68a" transparent opacity={0.15} depthWrite={false} />
      </mesh>
      {showName && (
        <Html position={[0, 2.05, 0]} center distanceFactor={14} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div
            className="whitespace-nowrap rounded px-1.5 text-xs font-bold"
            style={{ color: team === 'RED' ? '#fca5a5' : team === 'BLUE' ? '#93c5fd' : '#e5e7eb', textShadow: '0 1px 2px #000' }}
          >
            {name}
          </div>
        </Html>
      )}
    </group>
  );
}
