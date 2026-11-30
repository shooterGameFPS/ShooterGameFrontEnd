'use client';

import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';
import { playFootstep } from '../../lib/audio';
import { local } from '../../lib/local';
import { playerIndex, useGame } from '../../lib/store';
import type { Team } from '../../lib/types';
import Soldier, { type SoldierState } from './Soldier';
import type { CharacterSkin } from './rigCharacter';

/** Smoothed positions of every rendered player, shared with the minimap and local raycasts. */
export const rendered = new Map<string, { x: number; y: number; z: number; yaw: number; crouching: boolean; alive: boolean }>();

function angleDiff(a: number, b: number) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function Avatar({ id, isLocal }: { id: string; isLocal: boolean }) {
  const key = useGame(s => {
    const p = s.room?.players.find(x => x.id === id);
    return p ? [p.name, p.team, p.weapon ?? '', p.hasBomb, p.carryingFlag ?? '', p.alive].join('|') : '';
  });
  const myTeam = useGame(s => s.me?.team ?? 'NONE');
  const teamMode = useGame(s => s.room?.mode !== 'DM');
  const skin = useGame(s => {
    const room = s.room;
    const p = room?.players.find(x => x.id === id);
    if (!room || !p || room.mode === 'DM' || p.team === 'NONE') return 'neutro' as CharacterSkin;
    if (room.mode === 'SD') return (p.team === room.attackingTeam ? 'atacante' : 'defensor') as CharacterSkin;
    return (p.team === 'RED' ? 'atacante' : 'defensor') as CharacterSkin;
  });
  const group = useRef<THREE.Group>(null);
  const model = useRef<SoldierState>({ anim: 'IDLE', crouching: false, pitch: 0, speed: 0, spawnProtected: false });
  const step = useRef({ acc: 0, x: 0, z: 0 });
  const camPos = useRef(new THREE.Vector3());

  useFrame(({ camera }, dt) => {
    const p = playerIndex.get(id);
    const g = group.current;
    if (!p || !g) return;
    const tx = isLocal ? local.position.x : p.x;
    const ty = isLocal ? local.position.y : p.y;
    const tz = isLocal ? local.position.z : p.z;
    const tyaw = isLocal ? local.yaw : p.yaw;

    const dist = Math.hypot(g.position.x - tx, g.position.z - tz);
    if (dist > 4 || isLocal) {
      g.position.set(tx, ty, tz);
    } else {
      const k = 1 - Math.exp(-16 * dt);
      g.position.x += (tx - g.position.x) * k;
      g.position.y += (ty - g.position.y) * k;
      g.position.z += (tz - g.position.z) * k;
    }
    g.rotation.y += angleDiff(tyaw, g.rotation.y) * (1 - Math.exp(-18 * dt));

    // Fallen pose while dead
    const targetTilt = p.alive ? 0 : -Math.PI / 2;
    g.rotation.x += (targetTilt - g.rotation.x) * (1 - Math.exp(-10 * dt));
    if (!p.alive) g.position.y = ty + 0.16;

    model.current.anim = isLocal ? local.anim : p.anim;
    model.current.crouching = isLocal ? local.crouching : p.crouching;
    model.current.pitch = isLocal ? local.pitch : p.pitch;
    model.current.spawnProtected = p.spawnProtected;
    model.current.speed = isLocal ? local.speed : 0;

    rendered.set(id, { x: g.position.x, y: g.position.y, z: g.position.z, yaw: g.rotation.y, crouching: model.current.crouching, alive: p.alive });

    if (!isLocal && p.alive && (p.anim === 'WALK' || p.anim === 'RUN')) {
      const s = step.current;
      s.acc += Math.hypot(g.position.x - s.x, g.position.z - s.z);
      if (s.acc > 2.3) {
        s.acc = 0;
        camera.getWorldPosition(camPos.current);
        if (camPos.current.distanceTo(g.position) < 28) playFootstep({ x: g.position.x, y: g.position.y, z: g.position.z });
      }
    }
    step.current.x = g.position.x;
    step.current.z = g.position.z;
  });

  if (!key) return null;
  const [name, team, weapon, hasBomb, carryingFlag, alive] = key.split('|');
  const showName = !isLocal && alive === 'true' && teamMode && team === myTeam;
  return (
    <group ref={group} rotation-order="YXZ">
      <Soldier
        id={id}
        skin={skin}
        name={name}
        team={team as Team}
        weapon={weapon || null}
        hasBomb={hasBomb === 'true'}
        carryingFlag={(carryingFlag || null) as Team | null}
        showName={showName}
        getState={() => model.current}
      />
    </group>
  );
}

export default function Players() {
  const ids = useGame(useShallow(s => s.room?.players.map(p => p.id) ?? []));
  const me = useGame(s => s.playerId);
  const thirdPerson = useGame(s => s.ui.thirdPerson);
  return (
    <>
      {ids.map(id => (id === me && !thirdPerson ? null : <Avatar key={id} id={id} isLocal={id === me} />))}
    </>
  );
}
