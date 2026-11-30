import * as THREE from 'three';
import { addExplosion, addFlash, addImpact, addTracer, effects } from './effects';
import { raycastWorldNormal } from './physics';
import { local } from './local';
import {
  announce, pushChat, pushDamage, pushFeed, showHitmarker, toast, useGame, weaponDef,
} from './store';
import type { GameEvent, KillData, ShotData, Team } from './types';
import {
  playBeep, playExplosion, playHit, playHurt, playJingle, playPlant, playShot,
} from './audio';

const TEAM_COLOR: Record<Team, string> = { RED: '#f87171', BLUE: '#60a5fa', NONE: '#e5e7eb' };
export const teamName = (team: Team | null | undefined) => (team === 'RED' ? 'Red' : team === 'BLUE' ? 'Blue' : '');

const tmpFrom = new THREE.Vector3();
const tmpTo = new THREE.Vector3();

function myTeam(): Team {
  return useGame.getState().me?.team ?? 'NONE';
}

function systemChat(text: string) {
  pushChat({ name: '', team: 'NONE', text, teamOnly: false, system: true });
}

/** Events broadcast to the whole room. */
export function handleEvent(event: GameEvent) {
  const state = useGame.getState();
  const me = state.playerId;
  const d = event.data as Record<string, unknown>;
  switch (event.type) {
    case 'SHOT':
      onShot(event.data as unknown as ShotData);
      break;
    case 'KILL': {
      const kill = event.data as unknown as KillData;
      pushFeed(kill);
      if (kill.victimId === me) {
        useGame.setState({
          killer: kill.killerId
            ? { id: kill.killerId, name: kill.killerName ?? '?', weapon: kill.weapon, headshot: kill.headshot }
            : null,
        });
        playHurt();
      }
      break;
    }
    case 'CHAT':
      if (!d.teamOnly || d.team === myTeam()) {
        pushChat({ name: String(d.name), team: d.team as Team, text: String(d.text), teamOnly: Boolean(d.teamOnly), system: false });
      }
      break;
    case 'PLAYER_JOINED':
      systemChat(`${d.name} joined`);
      break;
    case 'PLAYER_LEFT':
      systemChat(`${d.name} left`);
      break;
    case 'HOST_CHANGED':
      systemChat(`${d.name} is now the host`);
      break;
    case 'MATCH_START':
      local.teleportSeq = -1;
      break;
    case 'ROUND_START': {
      const attacking = d.attackingTeam === myTeam();
      announce(`Round ${d.round}`, '#fbbf24', attacking ? 'Attack — plant the bomb at A or B' : 'Defend sites A and B', 3000);
      break;
    }
    case 'ROUND_LIVE':
      announce('GO!', '#4ade80', undefined, 1200);
      break;
    case 'ROUND_END': {
      const winner = d.winner as Team;
      const reason: Record<string, string> = {
        ELIMINATION: 'Enemy team eliminated', TIME: 'Time ran out', BOMB_EXPLODED: 'Target destroyed',
        BOMB_DEFUSED: 'Bomb defused',
      };
      const won = winner === myTeam();
      announce(`${teamName(winner)} team wins the round`, TEAM_COLOR[winner], reason[String(d.reason)] ?? '', 3500);
      playJingle(won ? 'good' : 'bad');
      break;
    }
    case 'HALFTIME':
      announce('Halftime', '#fbbf24', 'Teams switch sides', 3500);
      playJingle('neutral');
      break;
    case 'BOMB_PLANTED':
      announce('Bomb planted', '#ef4444', `Site ${d.site}`, 2500);
      playPlant();
      break;
    case 'BOMB_DEFUSED':
      announce('Bomb defused', '#60a5fa', String(d.playerName), 2500);
      break;
    case 'BOMB_EXPLODED': {
      const pos = new THREE.Vector3(Number(d.x), Number(d.y) + 0.5, Number(d.z));
      addExplosion(pos);
      playExplosion(pos);
      break;
    }
    case 'BOMB_DROPPED':
      if (myTeam() === state.room?.attackingTeam) systemChat(`${d.playerName} dropped the bomb`);
      break;
    case 'BOMB_PICKUP':
      if (myTeam() === state.room?.attackingTeam) systemChat(`${d.playerName} picked up the bomb`);
      break;
    case 'PLANT_START':
    case 'DEFUSE_START':
      playBeep(new THREE.Vector3(Number(d.x ?? 0), 1, Number(d.z ?? 0)));
      break;
    case 'FLAG_TAKEN': {
      const ours = d.flagTeam === myTeam();
      announce(ours ? 'Our flag was taken!' : 'Enemy flag taken', ours ? '#f87171' : '#4ade80', String(d.playerName), 2200);
      playJingle(ours ? 'bad' : 'good');
      break;
    }
    case 'FLAG_DROPPED':
      systemChat(`${teamName(d.flagTeam as Team)} flag dropped by ${d.playerName}`);
      break;
    case 'FLAG_RETURNED':
      systemChat(`${teamName(d.flagTeam as Team)} flag returned${d.playerName ? ` by ${d.playerName}` : ''}`);
      break;
    case 'FLAG_CAPTURED': {
      const ours = d.team === myTeam();
      announce(`${teamName(d.team as Team)} team captured the flag!`, TEAM_COLOR[d.team as Team], String(d.playerName), 3000);
      playJingle(ours ? 'good' : 'bad');
      break;
    }
    case 'MATCH_END':
      playJingle(d.winnerTeam === myTeam() || d.winnerPlayerId === me ? 'good' : 'neutral');
      break;
    case 'RETURN_TO_LOBBY':
      local.teleportSeq = -1;
      break;
    default:
      break;
  }
}

/** Messages addressed to this player only. */
export function handleDirect(event: GameEvent) {
  if (event.type === 'NOTICE') toast(String(event.data.text), 'info');
}

function onShot(shot: ShotData) {
  const { playerId, room } = useGame.getState();
  const mine = shot.shooterId === playerId;
  const weapon = weaponDef(shot.weapon);
  effects.muzzle.set(shot.shooterId, performance.now());

  if (mine) {
    const kill = shot.hits.some(h => h.killed);
    const head = shot.hits.some(h => h.headshot);
    if (shot.hits.length > 0) {
      showHitmarker(kill, head);
      playHit(head, kill);
    }
    return; // local tracer and sound were already produced when firing
  }

  const [ox, oy, oz] = shot.origin;
  tmpFrom.set(ox, oy - 0.15, oz);
  if (weapon) playShot(weapon.category, tmpFrom);
  const map = useGame.getState().config?.map;
  if (weapon?.category !== 'MELEE') {
    addFlash(tmpFrom);
    for (const [x, y, z, kind] of shot.ends) {
      tmpTo.set(x, y, z);
      addTracer(tmpFrom, tmpTo);
      if (kind === 1) addImpact(tmpTo, true);
      else if (kind === 2 && map) {
        const dx = x - ox, dy = y - oy, dz = z - oz;
        const len = Math.hypot(dx, dy, dz) || 1;
        const hit = raycastWorldNormal(map, ox, oy, oz, dx / len, dy / len, dz / len, len + 0.5);
        addImpact(tmpTo, false, new THREE.Vector3(...hit.normal));
      }
    }
  }
  for (const hit of shot.hits) {
    if (hit.targetId === playerId) {
      pushDamage(ox, oz);
      playHurt();
    }
  }
  if (room && shot.hits.some(h => h.targetId === playerId)) {
    local.punchPitch += 0.02;
  }
}
