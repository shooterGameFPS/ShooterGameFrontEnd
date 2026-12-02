import * as THREE from 'three';

/**
 * Mutable, per-frame state of the local player. Lives outside React so the 60 fps loop
 * never triggers re-renders; HUD components poll what they need.
 */
export const local = {
  position: new THREE.Vector3(),
  velocity: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  grounded: true,
  crouching: false,
  crouchBlend: 0,
  sprinting: false,
  speed: 0,
  anim: 'IDLE' as string,
  teleportSeq: -1,
  /** Round number of the last server teleport, to tell round-start spawns from corrections. */
  round: -1,
  alive: false,

  /** Visual aim punch from recoil, recovers over time. */
  punchPitch: 0,
  punchYaw: 0,
  /** Consecutive shots, drives spray bloom. */
  sprayCount: 0,
  lastShotAt: 0,
  nextFireAt: 0,
  triggerHeld: false,
  triggerConsumed: false,
  scoped: false,
  /** Aiming down sights (non-scoped weapons). */
  ads: false,
  adsBlend: 0,
  /** Current spread in radians, read by the crosshair. */
  spread: 0,

  predictedMagazine: -1,
  lastServerMagazine: -1,
  lastServerWeapon: '' as string,

  interacting: null as null | 'PLANT' | 'DEFUSE',
  lastSentAt: 0,
  footstepDistance: 0,
  spectateIndex: 0,
  fps: 0,
};

export function resetLocal() {
  local.velocity.set(0, 0, 0);
  local.sprayCount = 0;
  local.punchPitch = 0;
  local.punchYaw = 0;
  local.triggerHeld = false;
  local.scoped = false;
  local.ads = false;
  local.interacting = null;
  local.teleportSeq = -1;
  local.round = -1;
  local.predictedMagazine = -1;
  local.lastServerMagazine = -1;
}

/** Pressed keys by KeyboardEvent.code; cleared when focus is lost. */
export const keys = new Set<string>();

export function eyeHeight(crouchBlend: number) {
  return 1.55 - 0.4 * crouchBlend;
}
