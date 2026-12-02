import * as THREE from 'three';

/** Short-lived visual effects, written by event handlers and drawn by <Effects/>. */
export interface Tracer { from: THREE.Vector3; to: THREE.Vector3; born: number; life: number }
export interface Impact { pos: THREE.Vector3; normal: THREE.Vector3; born: number; player: boolean; handled: boolean }
export interface Explosion { pos: THREE.Vector3; born: number; handled: boolean }
export interface Flash { pos: THREE.Vector3; born: number }

export const effects = {
  tracers: [] as Tracer[],
  impacts: [] as Impact[],
  explosions: [] as Explosion[],
  flashes: [] as Flash[],
  /** Last shot time per player id, for third-person muzzle flashes. */
  muzzle: new Map<string, number>(),
  /** Local first-person muzzle flash and casing ejection. */
  localMuzzleAt: 0,
  localShots: 0,
};

const UP = new THREE.Vector3(0, 1, 0);

export function addTracer(from: THREE.Vector3, to: THREE.Vector3) {
  effects.tracers.push({ from: from.clone(), to: to.clone(), born: performance.now(), life: 70 + from.distanceTo(to) * 1.2 });
  if (effects.tracers.length > 64) effects.tracers.shift();
}

export function addImpact(pos: THREE.Vector3, player: boolean, normal: THREE.Vector3 = UP) {
  effects.impacts.push({ pos: pos.clone(), normal: normal.clone(), born: performance.now(), player, handled: false });
  if (effects.impacts.length > 64) effects.impacts.shift();
}

export function addExplosion(pos: THREE.Vector3) {
  effects.explosions.push({ pos: pos.clone(), born: performance.now(), handled: false });
}

export function addFlash(pos: THREE.Vector3) {
  effects.flashes.push({ pos: pos.clone(), born: performance.now() });
  if (effects.flashes.length > 8) effects.flashes.shift();
}
