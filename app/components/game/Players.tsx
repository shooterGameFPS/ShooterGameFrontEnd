'use client';

import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';
import { playFootstep } from '../../lib/audio';
import { local } from '../../lib/local';
import { playerIndex, useGame } from '../../lib/store';
import type { Team } from '../../lib/types';
import { hasMixamo } from './mixamo';
import Soldier, { type SoldierState } from './Soldier';
import { skinFor } from '../../lib/skins';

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
  const skin = useGame(s => skinFor(s.room, s.room?.players.find(x => x.id === id)));
  const animatedDeath = hasMixamo(skin);

  const group = useRef<THREE.Group>(null);
  const model = useRef<SoldierState>({ anim: 'IDLE', crouching: false, pitch: 0, speed: 0, spawnProtected: false, velX: 0, velZ: 0, yaw: 0 });
  const vel = useRef({ x: 0, z: 0, px: NaN, pz: NaN });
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
    // Animated characters play a death clip; the auto-rigged ones just fall over.
    const targetTilt = p.alive || animatedDeath ? 0 : -Math.PI / 2;
    g.rotation.x += (targetTilt - g.rotation.x) * (1 - Math.exp(-10 * dt));
    if (!p.alive && !animatedDeath) g.position.y = ty + 0.16;

    model.current.anim = isLocal ? local.anim : p.anim;
    model.current.crouching = isLocal ? local.crouching : p.crouching;
    model.current.pitch = isLocal ? local.pitch : p.pitch;
    model.current.spawnProtected = p.spawnProtected;
    model.current.alive = p.alive;
    // Smoothed velocity from the rendered motion (works for remote players and bots too).
    const v = vel.current;
    if (Number.isFinite(v.px) && dt > 0) {
      const k2 = 1 - Math.exp(-8 * dt);
      v.x += ((g.position.x - v.px) / dt - v.x) * k2;
      v.z += ((g.position.z - v.pz) / dt - v.z) * k2;
    }
    v.px = g.position.x;
    v.pz = g.position.z;
    if (isLocal) {
      v.x = local.velocity.x;
      v.z = local.velocity.z;
    }
    if (Math.hypot(v.x, v.z) > 12) v.x = v.z = 0; // teleport/respawn
    model.current.velX = v.x;
    model.current.velZ = v.z;
    model.current.yaw = g.rotation.y;
    model.current.speed = Math.hypot(v.x, v.z);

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
  const thirdPerson = useGame(s => s.ui.cameraMode !== 'first');
  return (
    <>
      {ids.map(id => (id === me && !thirdPerson ? null : <Avatar key={id} id={id} isLocal={id === me} />))}
    </>
  );
}
