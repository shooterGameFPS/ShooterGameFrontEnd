import * as THREE from 'three';

/** Short-lived visual effects, written by event handlers and drawn by <Effects/>. */
export interface Tracer { from: THREE.Vector3; to: THREE.Vector3; born: number; life: number }
export interface Impact { pos: THREE.Vector3; born: number; player: boolean }
export interface Explosion { pos: THREE.Vector3; born: number }

export const effects = {
  tracers: [] as Tracer[],
  impacts: [] as Impact[],
  explosions: [] as Explosion[],
  /** Last shot time per player id, for third-person muzzle flashes. */
  muzzle: new Map<string, number>(),
  /** Local first-person muzzle flash. */
  localMuzzleAt: 0,
};

export function addTracer(from: THREE.Vector3, to: THREE.Vector3) {
  effects.tracers.push({ from: from.clone(), to: to.clone(), born: performance.now(), life: 90 });
  if (effects.tracers.length > 64) effects.tracers.shift();
}

export function addImpact(pos: THREE.Vector3, player: boolean) {
  effects.impacts.push({ pos: pos.clone(), born: performance.now(), player });
  if (effects.impacts.length > 80) effects.impacts.shift();
}

export function addExplosion(pos: THREE.Vector3) {
  effects.explosions.push({ pos: pos.clone(), born: performance.now() });
}
