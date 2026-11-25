import type { WeaponCategory, WeaponDef } from './types';

/** Side-view sprite for HUD and buy menu. */
export function weaponSprite(id: string | null | undefined): string {
  switch (id) {
    case 'AK47': return '/weapons/ak47.png';
    case 'M4A1S': return '/weapons/m4a1s.png';
    case 'AWP': return '/weapons/awp.png';
    case 'UMP45': return '/weapons/ump45.png';
    case 'NOVA': return '/weapons/nova.png';
    case 'KNIFE': return '/weapons/knife.png';
    case 'GLOCK':
    case 'USP':
    case 'DEAGLE':
      return '/weapons/pistol.png';
    default:
      return '/weapons/pistol.png';
  }
}

export const CATEGORY_LABEL: Record<WeaponCategory, string> = {
  MELEE: 'Melee',
  PISTOL: 'Pistols',
  SMG: 'SMGs',
  SHOTGUN: 'Shotguns',
  RIFLE: 'Rifles',
  SNIPER: 'Snipers',
};

export interface SpreadInput {
  weapon: WeaponDef;
  speed: number;
  grounded: boolean;
  crouching: boolean;
  scoped: boolean;
  sprayCount: number;
}

/** Inaccuracy cone half-angle in radians. */
export function computeSpread({ weapon, speed, grounded, crouching, scoped, sprayCount }: SpreadInput): number {
  if (weapon.category === 'MELEE') return 0;
  let spread = weapon.spread;
  if (weapon.scope) spread = scoped ? 0.0015 : weapon.spread;
  const moving = Math.min(1, speed / 5);
  spread += weapon.moveSpread * moving * moving;
  if (!grounded) spread += weapon.moveSpread * 1.5 + 0.03;
  if (weapon.automatic) spread += Math.min(0.06, sprayCount * 0.0035 * weapon.recoil);
  if (crouching && grounded) spread *= 0.75;
  return spread;
}

/** Random unit vector inside a cone around `dir`. */
export function jitter(dir: [number, number, number], spread: number): [number, number, number] {
  if (spread <= 0) return dir;
  const [x, y, z] = dir;
  // Orthonormal basis around dir
  const upX = Math.abs(y) < 0.99 ? 0 : 1;
  const upY = Math.abs(y) < 0.99 ? 1 : 0;
  let rx = upY * z - 0 * y, ry = 0 * x - upX * z, rz = upX * y - upY * x;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  const ux = y * rz - z * ry, uy = z * rx - x * rz, uz = x * ry - y * rx;
  const r = spread * Math.sqrt(Math.random());
  const a = Math.random() * Math.PI * 2;
  const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
  const nx = x + rx * ca + ux * sa, ny = y + ry * ca + uy * sa, nz = z + rz * ca + uz * sa;
  const l = Math.hypot(nx, ny, nz);
  return [nx / l, ny / l, nz / l];
}
