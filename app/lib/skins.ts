import type { PlayerView, RoomState } from './types';

export type CharacterSkin = 'atacante' | 'defensor' | 'neutro';

/**
 * Character per player: S&D shows the role (attacker/defender, swapping at halftime),
 * TDM/CTF map RED to the attacker and BLUE to the defender, DM uses the neutral soldier.
 */
export function skinFor(room: RoomState | null | undefined, p: PlayerView | null | undefined): CharacterSkin {
  if (!room || !p || room.mode === 'DM' || p.team === 'NONE') return 'neutro';
  if (room.mode === 'SD') return p.team === room.attackingTeam ? 'atacante' : 'defensor';
  return p.team === 'RED' ? 'atacante' : 'defensor';
}
