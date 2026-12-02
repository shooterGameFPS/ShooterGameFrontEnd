import type { Box, GameMap } from './types';

/** Must match backend GameMap constants. */
export const PLAYER_RADIUS = 0.3;
export const STAND_HEIGHT = 1.7;
export const CROUCH_HEIGHT = 1.25;
export const STEP_HEIGHT = 0.45;
export const GRAVITY = 22;
export const JUMP_SPEED = 7.6;
export const BASE_SPEED = 5;

function overlapsCylinder(b: Box, x: number, z: number, r: number, y0: number, y1: number) {
  if (y1 <= b.minY || y0 >= b.maxY) return false;
  const cx = Math.max(b.minX, Math.min(x, b.maxX));
  const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
  const dx = x - cx;
  const dz = z - cz;
  return dx * dx + dz * dz < r * r;
}

/** Highest top among boxes blocking a player standing at (x, y, z), or null if free. */
export function blockingTop(map: GameMap, x: number, y: number, z: number, height: number): number | null {
  let top: number | null = null;
  const feet = y + 0.02;
  for (const b of map.boxes) {
    if (overlapsCylinder(b, x, z, PLAYER_RADIUS, feet, y + height)) {
      top = top === null ? b.maxY : Math.max(top, b.maxY);
    }
  }
  const half = map.size / 2 - PLAYER_RADIUS;
  if (Math.abs(x) > half || Math.abs(z) > half) return 1000;
  return top;
}

/** Height of the walkable surface under (x, z), considering only surfaces at most `maxY`. */
export function groundAt(map: GameMap, x: number, z: number, maxY: number): number {
  let ground = 0;
  for (const b of map.boxes) {
    if (b.maxY <= maxY + 1e-3 && b.maxY > ground && overlapsCylinder(b, x, z, PLAYER_RADIUS * 0.8, b.maxY - 0.01, b.maxY)) {
      ground = b.maxY;
    }
  }
  return ground;
}

/**
 * Moves horizontally by (dx, dz), sliding along walls and stepping onto low obstacles.
 * Mutates and returns `pos`.
 */
export function moveHorizontal(map: GameMap, pos: { x: number; y: number; z: number }, dx: number, dz: number,
  height: number, grounded: boolean) {
  for (const axis of ['x', 'z'] as const) {
    const delta = axis === 'x' ? dx : dz;
    if (delta === 0) continue;
    const nx = axis === 'x' ? pos.x + delta : pos.x;
    const nz = axis === 'z' ? pos.z + delta : pos.z;
    const top = blockingTop(map, nx, pos.y, nz, height);
    if (top === null) {
      pos[axis] += delta;
    } else if (grounded && top - pos.y <= STEP_HEIGHT && blockingTop(map, nx, top, nz, height) === null) {
      pos.y = top;
      pos[axis] += delta;
    } else if (!grounded && top - pos.y <= 0.25 && blockingTop(map, nx, top, nz, height) === null) {
      // Ledge assist while jumping onto crates.
      pos.y = top;
      pos[axis] += delta;
    }
  }
  return pos;
}

/** Ray vs AABB slab test; returns distance or -1. */
export function rayAabb(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number, maxT: number) {
  let tMin = 0;
  let tMax = maxT;
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  const lo = [minX, minY, minZ];
  const hi = [maxX, maxY, maxZ];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < lo[i] || o[i] > hi[i]) return -1;
      continue;
    }
    let t1 = (lo[i] - o[i]) / d[i];
    let t2 = (hi[i] - o[i]) / d[i];
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return -1;
  }
  return tMin;
}

/** Distance to the first wall or the floor along a unit ray. */
export function raycastWorld(map: GameMap, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number) {
  let best = maxT;
  for (const b of map.boxes) {
    const t = rayAabb(ox, oy, oz, dx, dy, dz, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ, best);
    if (t >= 0 && t < best) best = t;
  }
  if (dy < -1e-6) {
    const tFloor = -oy / dy;
    if (tFloor >= 0 && tFloor < best) best = tFloor;
  }
  return best;
}

/** Like raycastWorld, but also returns the surface normal of the hit. */
export function raycastWorldNormal(map: GameMap, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number) {
  let best = maxT;
  let hit: Box | null = null;
  for (const b of map.boxes) {
    const t = rayAabb(ox, oy, oz, dx, dy, dz, b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ, best);
    if (t >= 0 && t < best) {
      best = t;
      hit = b;
    }
  }
  let normal: [number, number, number] = [0, 1, 0];
  if (dy < -1e-6) {
    const tFloor = -oy / dy;
    if (tFloor >= 0 && tFloor < best) return { t: tFloor, normal, hit: true };
  }
  if (!hit) return { t: best, normal, hit: false };
  const px = ox + dx * best, py = oy + dy * best, pz = oz + dz * best;
  const faces: [number, [number, number, number]][] = [
    [Math.abs(px - hit.minX), [-1, 0, 0]], [Math.abs(px - hit.maxX), [1, 0, 0]],
    [Math.abs(py - hit.minY), [0, -1, 0]], [Math.abs(py - hit.maxY), [0, 1, 0]],
    [Math.abs(pz - hit.minZ), [0, 0, -1]], [Math.abs(pz - hit.maxZ), [0, 0, 1]],
  ];
  faces.sort((a, b) => a[0] - b[0]);
  normal = faces[0][1];
  return { t: best, normal, hit: true };
}

export function lineOfSight(map: GameMap, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return true;
  return raycastWorld(map, ax, ay, az, dx / len, dy / len, dz / len, len) >= len - 1e-3;
}

/** Forward vector for yaw/pitch (yaw 0 looks toward -Z), matching the server. */
export function direction(yaw: number, pitch: number): [number, number, number] {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
}
