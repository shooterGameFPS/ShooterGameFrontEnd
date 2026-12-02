'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import {
  playEmpty, playFootstep, playJumpLand, playReload, playShot, setListener, unlockAudio,
} from '../../lib/audio';
import { addFlash, addImpact, addTracer, effects } from '../../lib/effects';
import { eyeHeight, keys, local, resetLocal } from '../../lib/local';
import { net } from '../../lib/net';
import {
  BASE_SPEED, CROUCH_HEIGHT, GRAVITY, JUMP_SPEED, STAND_HEIGHT, blockingTop, direction, groundAt, moveHorizontal,
  rayAabb, raycastWorld, raycastWorldNormal,
} from '../../lib/physics';
import { playerIndex, useGame, weaponDef } from '../../lib/store';
import type { GameMap, PlayerView, RoomState } from '../../lib/types';
import { computeSpread, jitter } from '../../lib/weapons';
import { rendered } from './Players';

/** Larger mouse steps (px per event) are treated as the browser's pointer-lock glitch and ignored. */
const MAX_MOUSE_STEP = 450;
const PREVENT = new Set(['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3', 'F5']);

function availableSlots(me: PlayerView) {
  return me.slots.map(s => s.slot).sort();
}

function switchSlot(slot: number) {
  const me = useGame.getState().me;
  if (!me?.alive) return;
  if (slot !== 0 && (!me.slots.some(s => s.slot === slot) || slot === me.activeSlot)) return;
  local.scoped = false;
  local.sprayCount = 0;
  net.send('/game/switch', { slot });
}

function cycleSlot(dir: number) {
  const me = useGame.getState().me;
  if (!me?.alive) return;
  const slots = availableSlots(me);
  const idx = slots.indexOf(me.activeSlot);
  const next = slots[(idx + dir + slots.length) % slots.length];
  if (next !== undefined) switchSlot(next);
}

/** Distance along the ray to the nearest other player, for local tracer endpoints. */
function rayPlayers(selfId: string, ox: number, oy: number, oz: number, d: [number, number, number], maxT: number) {
  let best = maxT;
  rendered.forEach((p, id) => {
    if (id === selfId || !p.alive) return;
    const h = p.crouching ? 1.36 : 1.72;
    const t = rayAabb(ox, oy, oz, d[0], d[1], d[2], p.x - 0.3, p.y, p.z - 0.3, p.x + 0.3, p.y + h, p.z + 0.3, best);
    if (t >= 0 && t < best) best = t;
  });
  return best;
}

function spectateTarget(room: RoomState, me: PlayerView): PlayerView | null {
  const mates = room.players.filter(p => p.alive && p.id !== me.id && (room.mode === 'DM' || p.team === me.team));
  if (mates.length === 0) return null;
  return mates[((local.spectateIndex % mates.length) + mates.length) % mates.length];
}

export default function LocalPlayer({ map }: { map: GameMap }) {
  const { camera, gl } = useThree();
  const tmp = useMemo(() => ({
    eye: new THREE.Vector3(),
    muzzle: new THREE.Vector3(),
    end: new THREE.Vector3(),
    forward: new THREE.Vector3(),
    right: new THREE.Vector3(),
    look: new THREE.Vector3(),
    euler: new THREE.Euler(0, 0, 0, 'YXZ'),
  }), []);

  useEffect(() => {
    camera.rotation.order = 'YXZ';
    resetLocal();
    const locked = () => document.pointerLockElement === gl.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      const st = useGame.getState();
      if (st.ui.chat || e.target instanceof HTMLInputElement) return;
      // Game keys and modifier combinations (Ctrl+S save, Ctrl+D bookmark, Ctrl+R reload...) must
      // not reach the browser mid-match. Keys it reserves (Ctrl+W, Ctrl+T) need the fullscreen
      // keyboard lock (see requestLock).
      const bound = Object.values(st.settings.keybinds).includes(e.code);
      if (PREVENT.has(e.code) || bound || e.ctrlKey || e.altKey || e.metaKey) e.preventDefault();
      keys.add(e.code);
      if (e.repeat) return;
      const kb = st.settings.keybinds;
      if (e.code === kb.reload) {
        const me = st.me;
        const slot = me?.slots.find(s => s.slot === me.activeSlot);
        const def = weaponDef(me?.weapon);
        if (me?.alive && slot && def && def.category !== 'MELEE' && slot.magazine < def.magazine && slot.reserve > 0) {
          local.scoped = false;
          net.send('/game/reload');
          playReload();
        }
      } else if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
        switchSlot(Number(e.code.slice(5)));
      } else if (e.code === 'KeyQ') {
        switchSlot(0);
      } else if (e.code === kb.drop) {
        net.send('/game/interact', { action: 'DROP_BOMB' });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onBlur = () => {
      keys.clear();
      local.triggerHeld = false;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!locked()) return;
      // Chrome/Edge on Windows sometimes report one bogus, huge movement while the pointer is
      // locked, which spun the camera without the mouse moving. A real hand doesn't move that far
      // in a single event (they arrive at 125-8000 Hz).
      if (Math.abs(e.movementX) > MAX_MOUSE_STEP || Math.abs(e.movementY) > MAX_MOUSE_STEP) return;
      const s = useGame.getState().settings;
      const sens = 0.0021 * s.sensitivity * (local.scoped ? 0.3 : 1);
      local.yaw -= e.movementX * sens;
      local.pitch -= e.movementY * sens * (s.invertY ? -1 : 1);
      local.pitch = Math.max(-1.5, Math.min(1.5, local.pitch));
    };
    const onMouseDown = (e: MouseEvent) => {
      if (!locked()) return;
      unlockAudio();
      const me = useGame.getState().me;
      if (e.button === 0) {
        if (me && !me.alive) local.spectateIndex++;
        local.triggerHeld = true;
      } else if (e.button === 2) {
        const def = weaponDef(me?.weapon);
        if (def?.scope) {
          if (me?.alive && me.reloadLeft === 0) local.scoped = !local.scoped;
        } else if (def && def.category !== 'MELEE') {
          local.ads = true;
        }
      }
    };
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        local.triggerHeld = false;
        local.triggerConsumed = false;
      } else if (e.button === 2) {
        local.ads = false;
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (locked() && Math.abs(e.deltaY) > 0) cycleSlot(e.deltaY > 0 ? 1 : -1);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('wheel', onWheel);
      keys.clear();
    };
  }, [camera, gl]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const st = useGame.getState();
    const { me, room, ui, settings } = st;
    local.fps = local.fps * 0.95 + (1 / Math.max(rawDt, 1e-3)) * 0.05;
    if (!me || !room) return;
    const now = performance.now();
    const p = local.position;
    const kb = settings.keybinds;
    const typing = ui.chat !== null;
    const locked = document.pointerLockElement === gl.domElement;
    const weapon = weaponDef(me.weapon);

    // ------------------------------------------------ server corrections & spawns
    if (me.teleportSeq !== local.teleportSeq) {
      const firstSync = local.teleportSeq === -1;
      const respawned = !local.alive && me.alive;
      // A new round's spawn arrives in the same snapshot as the new round number. Anything else is
      // a position correction: it must not touch the aim (the server's yaw lags by the ping, and
      // resetting it made the camera snap during buy time).
      const newRound = room.round !== local.round;
      local.teleportSeq = me.teleportSeq;
      local.round = room.round;
      p.set(me.x, me.y, me.z);
      local.velocity.set(0, 0, 0);
      if (firstSync || respawned || newRound) {
        local.yaw = me.yaw;
        local.pitch = 0;
      }
    }
    if (!local.alive && me.alive) {
      p.set(me.x, me.y, me.z);
      local.yaw = me.yaw;
      local.pitch = 0;
    }
    local.alive = me.alive;

    // ------------------------------------------------ movement
    if (me.alive) {
      const canMove = !typing && room.phase !== 'MATCH_END' && local.interacting === null;
      let fx = 0, fz = 0;
      if (canMove) {
        if (keys.has(kb.forward)) fz -= 1;
        if (keys.has(kb.backward)) fz += 1;
        if (keys.has(kb.left)) fx -= 1;
        if (keys.has(kb.right)) fx += 1;
      }
      const wantCrouch = canMove && keys.has(kb.crouch) || local.interacting !== null;
      if (wantCrouch) local.crouching = true;
      else if (local.crouching && blockingTop(map, p.x, p.y, p.z, STAND_HEIGHT) === null) local.crouching = false;
      local.crouchBlend += ((local.crouching ? 1 : 0) - local.crouchBlend) * Math.min(1, dt * 12);
      local.sprinting = canMove && keys.has(kb.sprint) && !local.crouching && fz < 0 && !local.scoped && !local.ads;

      const len = Math.hypot(fx, fz);
      if (len > 0) {
        fx /= len;
        fz /= len;
      }
      const sin = Math.sin(local.yaw), cos = Math.cos(local.yaw);
      const wx = fx * cos + fz * sin;
      const wz = -fx * sin + fz * cos;
      const speed = BASE_SPEED * (weapon?.speedMultiplier ?? 1) * (local.sprinting ? 1.3 : 1)
        * (local.crouching ? 0.5 : 1) * (local.scoped ? 0.55 : 1) * (1 - local.adsBlend * 0.4);
      const accel = local.grounded ? 14 : 2.5;
      const v = local.velocity;
      v.x += (wx * speed - v.x) * Math.min(1, accel * dt);
      v.z += (wz * speed - v.z) * Math.min(1, accel * dt);
      if (!canMove && local.grounded) v.set(0, v.y, 0);

      if (canMove && keys.has(kb.jump) && local.grounded && !local.crouching) {
        v.y = JUMP_SPEED;
        local.grounded = false;
      }

      const height = local.crouching ? CROUCH_HEIGHT : STAND_HEIGHT;
      moveHorizontal(map, p, v.x * dt, v.z * dt, height, local.grounded);

      v.y -= GRAVITY * dt;
      let ny = p.y + v.y * dt;
      const ground = groundAt(map, p.x, p.z, p.y + 0.05);
      if (ny <= ground) {
        if (!local.grounded && v.y < -7) playJumpLand();
        ny = ground;
        v.y = 0;
        local.grounded = true;
      } else {
        local.grounded = false;
      }
      p.y = ny;

      if (room.mode === 'SD' && room.phase === 'BUY') {
        const attacker = me.team === room.attackingTeam;
        p.z = attacker ? Math.max(map.buyLineZ, p.z) : Math.min(-map.buyLineZ, p.z);
      }
      const half = map.size / 2 - 0.35;
      p.x = Math.max(-half, Math.min(half, p.x));
      p.z = Math.max(-half, Math.min(half, p.z));

      local.speed = Math.hypot(v.x, v.z);
      local.anim = !local.grounded ? 'JUMP'
        : local.speed > 0.5 ? (local.crouching ? 'CROUCH_WALK' : local.sprinting ? 'RUN' : 'WALK')
          : local.crouching ? 'CROUCH' : 'IDLE';

      if (local.grounded && !local.crouching && local.speed > 3.5) {
        local.footstepDistance += local.speed * dt;
        if (local.footstepDistance > 2.4) {
          local.footstepDistance = 0;
          playFootstep();
        }
      }
    } else {
      local.velocity.set(0, 0, 0);
      local.interacting = null;
      local.scoped = false;
      local.speed = 0;
    }

    // ------------------------------------------------ bomb plant / defuse (hold)
    if (room.mode === 'SD' && me.alive && room.phase === 'LIVE') {
      const holding = !typing && keys.has(kb.interact);
      const bomb = room.bomb;
      if (!holding) interactLatch = false;
      if (holding && local.interacting === null && !interactLatch) {
        const inSite = map.bombSites.some(z => p.x >= z.minX && p.x <= z.maxX && p.z >= z.minZ && p.z <= z.maxZ);
        const bombDist = Math.hypot(p.x - bomb.x, p.y - bomb.y, p.z - bomb.z);
        if (me.hasBomb && inSite && local.grounded) {
          local.interacting = 'PLANT';
          net.send('/game/interact', { action: 'PLANT_START' });
        } else if (me.team !== room.attackingTeam && bomb.status === 'PLANTED'
          && bombDist < (st.config?.rules.defuseRange ?? 2)) {
          local.interacting = 'DEFUSE';
          net.send('/game/interact', { action: 'DEFUSE_START' });
        }
        if (local.interacting) {
          local.velocity.set(0, 0, 0);
          interactStartedAt = now;
        }
      } else if (local.interacting && !holding) {
        net.send('/game/interact', { action: local.interacting === 'PLANT' ? 'PLANT_STOP' : 'DEFUSE_STOP' });
        local.interacting = null;
      } else if (local.interacting && now - interactStartedAt > 500) {
        const serverActive = local.interacting === 'PLANT' ? bomb.planterId === me.id : bomb.defuserId === me.id;
        if (!serverActive) {
          local.interacting = null;
          interactLatch = true;
        }
      }
    } else if (local.interacting) {
      local.interacting = null;
    }

    // ------------------------------------------------ ammo prediction
    const slot = me.slots.find(s => s.slot === me.activeSlot);
    if (slot) {
      if (me.weapon !== local.lastServerWeapon || slot.magazine > local.lastServerMagazine || local.predictedMagazine < 0) {
        local.predictedMagazine = slot.magazine;
      } else {
        local.predictedMagazine = Math.min(local.predictedMagazine, slot.magazine);
      }
      if (me.weapon !== local.lastServerWeapon) local.scoped = false;
      local.lastServerMagazine = slot.magazine;
      local.lastServerWeapon = me.weapon ?? '';
    }
    if (me.reloadLeft > 0) local.scoped = false;
    const canAds = local.ads && me.alive && me.reloadLeft === 0 && !local.sprinting && weapon?.category !== 'MELEE' && !weapon?.scope;
    local.adsBlend += ((canAds ? 1 : 0) - local.adsBlend) * Math.min(1, dt * 14);

    // ------------------------------------------------ shooting
    const eyeY = p.y + eyeHeight(local.crouchBlend);
    if (weapon) {
      local.spread = computeSpread({
        weapon, speed: local.speed, grounded: local.grounded, crouching: local.crouching, scoped: local.scoped,
        sprayCount: local.sprayCount,
      }) * (1 - local.adsBlend * 0.55);
    }
    const combat = room.phase === 'LIVE' || room.phase === 'ROUND_END';
    const canShoot = me.alive && combat && weapon && locked && !typing && !ui.buyOpen && local.interacting === null
      && me.reloadLeft === 0;
    if (local.triggerHeld && canShoot && weapon && now >= local.nextFireAt) {
      const melee = weapon.category === 'MELEE';
      if (!weapon.automatic && local.triggerConsumed) {
        // semi-automatic: one shot per click
      } else if (!melee && local.predictedMagazine <= 0) {
        if (!local.triggerConsumed) {
          playEmpty();
          if (slot && slot.reserve > 0) {
            net.send('/game/reload');
            playReload();
          }
        }
        local.triggerConsumed = true;
      } else {
        fire(map, me, weapon, eyeY, now);
      }
    }
    if (!local.triggerHeld && now - local.lastShotAt > 250) {
      local.sprayCount = Math.max(0, local.sprayCount - dt * 20);
    }

    // ------------------------------------------------ camera
    local.punchPitch *= Math.exp(-10 * dt);
    local.punchYaw *= Math.exp(-10 * dt);
    const cam = camera as THREE.PerspectiveCamera;
    if (me.alive) {
      tmp.euler.set(local.pitch + local.punchPitch, local.yaw + local.punchYaw, 0, 'YXZ');
      if (ui.cameraMode === 'front') {
        // Facing the character, orbiting with the aim so animations can be inspected.
        const pivot = tmp.eye.set(p.x, p.y + 1.15 - local.crouchBlend * 0.3, p.z);
        tmp.forward.set(...direction(local.yaw, -local.pitch * 0.5));
        const dist0 = 2.8;
        const fx = tmp.forward.x, fy = tmp.forward.y + 0.12, fz = tmp.forward.z;
        const fl = Math.hypot(fx, fy, fz);
        const hit = raycastWorld(map, pivot.x, pivot.y, pivot.z, fx / fl, fy / fl, fz / fl, dist0);
        const dist = Math.max(0.6, hit - 0.25);
        camera.position.set(pivot.x + (fx / fl) * dist, pivot.y + (fy / fl) * dist, pivot.z + (fz / fl) * dist);
        camera.lookAt(pivot);
      } else if (ui.cameraMode === 'third') {
        const pivot = tmp.eye.set(p.x, eyeY, p.z);
        tmp.forward.set(...direction(local.yaw, local.pitch));
        tmp.right.set(Math.cos(local.yaw), 0, -Math.sin(local.yaw));
        const back = 3.4;
        const dirX = -tmp.forward.x * back + tmp.right.x * 0.75;
        const dirY = -tmp.forward.y * back + 0.3;
        const dirZ = -tmp.forward.z * back + tmp.right.z * 0.75;
        const dl = Math.hypot(dirX, dirY, dirZ);
        const hit = raycastWorld(map, pivot.x, pivot.y, pivot.z, dirX / dl, dirY / dl, dirZ / dl, dl);
        const dist = Math.max(0.4, hit - 0.25);
        camera.position.set(pivot.x + (dirX / dl) * dist, pivot.y + (dirY / dl) * dist, pivot.z + (dirZ / dl) * dist);
      } else {
        camera.position.set(p.x, eyeY, p.z);
      }
      if (ui.cameraMode !== 'front') camera.quaternion.setFromEuler(tmp.euler);
    } else {
      deathCamera(camera, room, me, map, dt, tmp);
    }
    const targetFov = weapon?.scope && local.scoped && me.alive ? 20 : settings.fov * (1 - local.adsBlend * 0.22);
    if (Math.abs(cam.fov - targetFov) > 0.05) {
      cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 18);
      cam.updateProjectionMatrix();
    }

    camera.getWorldDirection(tmp.look);
    setListener(camera.position, tmp.look);

    // ------------------------------------------------ network
    if (me.alive && room.phase !== 'MATCH_END' && now - local.lastSentAt >= 50) {
      local.lastSentAt = now;
      net.send('/game/move', {
        x: round(p.x), y: round(p.y), z: round(p.z), yaw: round(local.yaw), pitch: round(local.pitch),
        crouching: local.crouching, anim: local.anim,
      });
    }
  });

  return null;
}

let interactStartedAt = 0;
/** Set when the server refused or finished an interaction; cleared when the key is released. */
let interactLatch = false;

function round(v: number) {
  return Math.round(v * 1000) / 1000;
}

function fire(map: GameMap, me: PlayerView, weapon: NonNullable<ReturnType<typeof weaponDef>>, eyeY: number, now: number) {
  const p = local.position;
  local.nextFireAt = now + weapon.fireIntervalMs;
  local.triggerConsumed = true;
  local.lastShotAt = now;
  if (weapon.category !== 'MELEE') local.predictedMagazine--;

  const aimPitch = local.pitch + local.punchPitch;
  const aimYaw = local.yaw + local.punchYaw;
  const base = direction(aimYaw, aimPitch);
  const dirs: [number, number, number][] = [];
  for (let i = 0; i < weapon.pellets; i++) {
    const spread = weapon.pellets > 1 ? local.spread + weapon.spread : local.spread;
    dirs.push(jitter(base, spread));
  }
  net.send('/game/fire', { origin: [round(p.x), round(eyeY), round(p.z)], dirs: dirs.map(d => d.map(round)) });

  playShot(weapon.category);
  effects.localMuzzleAt = now;
  effects.localShots++;
  if (weapon.category !== 'MELEE') {
    // Tracers start at the gun, not the eye.
    const right: [number, number, number] = [Math.cos(aimYaw), 0, -Math.sin(aimYaw)];
    const side = 0.14 * (1 - local.adsBlend);
    const drop = 0.13 - local.adsBlend * 0.08;
    const from = new THREE.Vector3(
      p.x + base[0] * 0.85 + right[0] * side,
      eyeY + base[1] * 0.85 - drop,
      p.z + base[2] * 0.85 + right[2] * side,
    );
    addFlash(from);
    const maxT = Math.min(weapon.maxRange, 120);
    for (const d of dirs) {
      const world = raycastWorldNormal(map, p.x, eyeY, p.z, d[0], d[1], d[2], maxT);
      const t = rayPlayers(me.id, p.x, eyeY, p.z, d, world.t);
      const end = new THREE.Vector3(p.x + d[0] * t, eyeY + d[1] * t, p.z + d[2] * t);
      addTracer(from, end);
      const hitPlayer = t < world.t;
      if (hitPlayer || world.hit) addImpact(end, hitPlayer, new THREE.Vector3(...world.normal));
    }
  }

  // Recoil: permanent climb plus a recovering view punch.
  const spray = Math.min(local.sprayCount, 12);
  const climb = weapon.recoil * 0.0075 * (1 + spray * 0.06);
  local.pitch = Math.min(1.5, local.pitch + climb);
  local.yaw += (Math.random() - 0.5) * weapon.recoil * 0.006 * (spray > 4 ? 1.6 : 1);
  local.punchPitch += weapon.recoil * 0.01;
  local.sprayCount++;
  if (weapon.scope) local.scoped = false;
  if (local.adsBlend > 0.5) local.punchPitch *= 0.6;
}

function deathCamera(camera: THREE.Camera, room: RoomState, me: PlayerView, map: GameMap, dt: number,
  tmp: { eye: THREE.Vector3 }) {
  const watch = room.mode === 'SD' || me.respawnIn === 0 ? spectateTarget(room, me) : null;
  if (watch) {
    const r = rendered.get(watch.id) ?? watch;
    const yaw = r.yaw;
    const pivotY = r.y + 1.5;
    const bx = Math.sin(yaw) * 3.2, bz = Math.cos(yaw) * 3.2;
    const dl = Math.hypot(bx, 1, bz);
    const hit = raycastWorld(map, r.x, pivotY, r.z, bx / dl, 1 / dl, bz / dl, dl);
    const k = Math.max(0.5, hit - 0.2) / dl;
    tmp.eye.set(r.x + bx * k, pivotY + k, r.z + bz * k);
    camera.position.lerp(tmp.eye, Math.min(1, dt * 10));
    camera.lookAt(r.x, pivotY, r.z);
    return;
  }
  // Death cam: rise above the body and look at the killer when known.
  const killer = useGame.getState().killer;
  const kp = killer ? playerIndex.get(killer.id) : undefined;
  tmp.eye.set(me.x, me.y + 3.2, me.z + 0.01);
  camera.position.lerp(tmp.eye, Math.min(1, dt * 3));
  if (kp && kp.alive) camera.lookAt(kp.x, kp.y + 1.2, kp.z);
  else camera.lookAt(me.x, me.y, me.z);
}
