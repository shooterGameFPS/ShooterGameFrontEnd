'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { playBeep } from '../../lib/audio';
import { useGame } from '../../lib/store';
import type { GameMap, Team, Zone } from '../../lib/types';

export function BombMesh({ scale = 1 }: { scale?: number }) {
  return (
    <group scale={scale}>
      <mesh castShadow>
        <boxGeometry args={[0.32, 0.1, 0.22]} />
        <meshStandardMaterial color="#3f3f46" roughness={0.6} />
      </mesh>
      {[-0.1, 0, 0.1].map(x => (
        <mesh key={x} position={[x, 0.01, 0]} castShadow>
          <cylinderGeometry args={[0.035, 0.035, 0.24, 8]} />
          <meshStandardMaterial color="#a16207" roughness={0.7} />
        </mesh>
      ))}
      <mesh position={[0, 0.056, 0.03]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.14, 0.09]} />
        <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={0.8} />
      </mesh>
      <mesh position={[0.08, 0.07, -0.06]}>
        <cylinderGeometry args={[0.006, 0.006, 0.12]} />
        <meshStandardMaterial color="#dc2626" />
      </mesh>
    </group>
  );
}

function letterTexture(letter: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
  ctx.font = 'bold 200px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 128, 140);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function BombSite({ zone }: { zone: Zone }) {
  const tex = useMemo(() => letterTexture(zone.name), [zone.name]);
  const w = zone.maxX - zone.minX;
  const d = zone.maxZ - zone.minZ;
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.PlaneGeometry(w, d)), [w, d]);
  return (
    <group position={[zone.minX + w / 2, 0.02, zone.minZ + d / 2]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial color="#facc15" transparent opacity={0.1} depthWrite={false} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#facc15" />
      </lineSegments>
      <mesh position={[0, 0, 0.01]}>
        <planeGeometry args={[Math.min(w, d) * 0.8, Math.min(w, d) * 0.8]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

function stripedTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(0, 80, 90, 0.25)';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 5;
  for (let i = -64; i < 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 64, 64);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(30, 4);
  return tex;
}

/** Spawn barriers shown during S&D buy time. */
function BuyBarriers({ map }: { map: GameMap }) {
  const tex = useMemo(() => stripedTexture(), []);
  const visible = useGame(s => s.room?.mode === 'SD' && s.room.phase === 'BUY');
  if (!visible) return null;
  return (
    <group>
      {[map.buyLineZ, -map.buyLineZ].map(z => (
        <mesh key={z} position={[0, 2.5, z]}>
          <planeGeometry args={[map.size, 5]} />
          <meshBasicMaterial map={tex} transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function FlagMesh({ team }: { team: Team }) {
  const cloth = useRef<THREE.Group>(null);
  const color = team === 'RED' ? '#ef4444' : '#3b82f6';
  useFrame(({ clock }) => {
    if (cloth.current) cloth.current.rotation.y = Math.sin(clock.elapsedTime * 2) * 0.15;
  });
  return (
    <group>
      <mesh position={[0, 1.4, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 2.8]} />
        <meshStandardMaterial color="#d1d5db" metalness={0.7} roughness={0.3} />
      </mesh>
      <group ref={cloth} position={[0, 2.35, 0]}>
        <mesh position={[0.45, 0, 0]} castShadow>
          <boxGeometry args={[0.9, 0.6, 0.03]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.35} />
        </mesh>
      </group>
      <pointLight color={color} intensity={4} distance={6} position={[0, 2, 0]} />
    </group>
  );
}

function FlagBase({ team, x, z }: { team: Team; x: number; z: number }) {
  const color = team === 'RED' ? '#ef4444' : '#3b82f6';
  return (
    <group position={[x, 0.03, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.2, 2.5, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.8} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.2, 48]} />
        <meshBasicMaterial color={color} transparent opacity={0.12} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Flags({ map }: { map: GameMap }) {
  const flags = useGame(s => s.room?.flags);
  if (!flags) return null;
  return (
    <group>
      <FlagBase team="RED" x={map.redFlag.x} z={map.redFlag.z} />
      <FlagBase team="BLUE" x={map.blueFlag.x} z={map.blueFlag.z} />
      {flags.filter(f => f.status !== 'CARRIED').map(f => (
        <group key={f.team} position={[f.x, f.y, f.z]}>
          <FlagMesh team={f.team} />
        </group>
      ))}
    </group>
  );
}

function Bomb() {
  const bomb = useGame(s => s.room?.bomb);
  const light = useRef<THREE.PointLight>(null);
  const lastBeep = useRef(0);
  useFrame(() => {
    const b = useGame.getState().room?.bomb;
    if (!b || b.status !== 'PLANTED' || !light.current) return;
    const left = b.timeLeft / 1000;
    const period = left > 20 ? 1000 : left > 10 ? 500 : left > 5 ? 250 : 120;
    const now = performance.now();
    if (now - lastBeep.current > period) {
      lastBeep.current = now;
      playBeep({ x: b.x, y: b.y + 0.2, z: b.z });
    }
    light.current.intensity = now - lastBeep.current < 80 ? 6 : 0.4;
  });
  if (!bomb || (bomb.status !== 'DROPPED' && bomb.status !== 'PLANTED')) return null;
  return (
    <group position={[bomb.x, bomb.y + 0.06, bomb.z]}>
      <BombMesh />
      <pointLight ref={light} color="#ef4444" distance={5} intensity={bomb.status === 'PLANTED' ? 1 : 1.5} position={[0, 0.3, 0]} />
      {bomb.status === 'DROPPED' && (
        <mesh position={[0, -0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.45, 0.55, 32]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.7} />
        </mesh>
      )}
    </group>
  );
}

function SpawnZones() {
  const mode = useGame(s => s.room?.mode);
  const attacking = useGame(s => s.room?.attackingTeam ?? 'RED');
  if (!mode || mode === 'DM' || mode === 'TDM') return null;
  const south: Team = mode === 'SD' ? attacking : 'RED';
  const north: Team = south === 'RED' ? 'BLUE' : 'RED';
  const zone = (team: Team, z: number) => (
    <mesh key={z} position={[0, 0.015, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[11, 8]} />
      <meshBasicMaterial color={team === 'RED' ? '#ef4444' : '#3b82f6'} transparent opacity={0.08} depthWrite={false} />
    </mesh>
  );
  return <group>{[zone(south, 25.5), zone(north, -25.5)]}</group>;
}

export default function Objectives({ map }: { map: GameMap }) {
  const mode = useGame(s => s.room?.mode);
  return (
    <group>
      {mode === 'SD' && map.bombSites.map(z => <BombSite key={z.name} zone={z} />)}
      {mode === 'SD' && <BuyBarriers map={map} />}
      {mode === 'SD' && <Bomb />}
      {mode === 'CTF' && <Flags map={map} />}
      <SpawnZones />
    </group>
  );
}
