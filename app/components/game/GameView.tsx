'use client';

import { useProgress } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { QUALITY } from '../../lib/settings';
import { playerIndex, setUi, useGame } from '../../lib/store';
import { unlockAudio } from '../../lib/audio';
import { local } from '../../lib/local';
import { viewmodel } from './viewmodelScene';
import Hud from '../hud/Hud';
import Atmosphere from './Atmosphere';
import Effects from './Effects';
import LocalPlayer from './LocalPlayer';
import Objectives from './Objectives';
import Players from './Players';
import PostFX from './PostFX';
import ViewModelLayer from './ViewModel';
import Village from './Village';

/** With ?debug in the URL, exposes the renderer state for automated checks. */
function DebugHook() {
  const { scene, camera, gl } = useThree();
  useEffect(() => {
    if (!window.location.search.includes('debug')) return;
    (window as unknown as Record<string, unknown>).__outpost = { scene, camera, gl, viewmodel, local, playerIndex, useGame };
  }, [scene, camera, gl]);
  return null;
}

/** The Keyboard Lock API (Chrome, Edge): only works in fullscreen. */
type KeyboardLock = { lock?: (keys?: string[]) => Promise<void>; unlock?: () => void };
const keyboardLock = () => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

/**
 * Enters fullscreen and locks the keyboard so every key reaches the game, including the ones the
 * browser keeps for itself (Ctrl+W closes the tab, Ctrl+T, Ctrl+N...). Needs a user gesture.
 */
function enterGameFullscreen() {
  if (!useGame.getState().settings.fullscreen) return;
  const lockKeys = () => keyboardLock()?.lock?.().catch(() => undefined);
  if (document.fullscreenElement) {
    lockKeys();
    return;
  }
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(lockKeys).catch(() => undefined);
}

export function exitGameFullscreen() {
  keyboardLock()?.unlock?.();
  if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
}

export function requestLock() {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-root canvas');
  const ui = useGame.getState().ui;
  if (!canvas || ui.buyOpen || ui.chat || document.pointerLockElement === canvas) return;
  enterGameFullscreen();
  // Raw mouse input (no OS acceleration) where supported: steadier aim, and it avoids Chrome's
  // erratic movement values on Windows. Older browsers ignore the option or reject it.
  const lock = canvas.requestPointerLock as (options?: { unadjustedMovement?: boolean }) => Promise<void> | void;
  try {
    const result = lock.call(canvas, { unadjustedMovement: true });
    if (result instanceof Promise) result.catch(() => (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => undefined));
  } catch {
    canvas.requestPointerLock();
  }
}

/**
 * While a match is on: asks before the tab is closed or reloaded (the fallback where the keyboard
 * can't be locked), and leaves fullscreen when the match view goes away.
 */
function BrowserGuard() {
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true; // legacy browsers need a truthy value besides preventDefault()
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      exitGameFullscreen();
    };
  }, []);
  return null;
}

/**
 * Joining a match: a loading screen until textures, models and the HDRI are on the GPU, then
 * "click to play". That click captures the mouse (and enters fullscreen), which browsers only
 * allow on a user gesture, and drops the player straight into the match.
 */
export function LoadingOverlay({ label = 'Entering the battlefield' }: { label?: string }) {
  const { progress, active } = useProgress();
  const entering = useGame(s => s.ui.entering);
  const mode = useGame(s => s.room?.mode);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!active && progress >= 100) {
      const t = setTimeout(() => setLoaded(true), 350);
      return () => clearTimeout(t);
    }
  }, [active, progress]);

  const play = () => {
    unlockAudio();
    setUi({ entering: false });
    requestLock();
    // If the browser refused the mouse capture, fall back to the pause menu's Resume button.
    setTimeout(() => {
      const { ui } = useGame.getState();
      if (!document.pointerLockElement && !ui.buyOpen && !ui.chat) setUi({ paused: true });
    }, 1200);
  };

  if (loaded && !entering) return null;
  if (loaded) {
    return (
      <button
        type="button"
        onClick={play}
        className="absolute inset-0 z-[80] flex cursor-pointer flex-col items-center justify-center bg-black/55 text-zinc-100 backdrop-blur-[2px]"
      >
        <div className="text-xs font-semibold uppercase tracking-[0.5em] text-zinc-400">{MODE_NAMES[mode ?? ''] ?? 'Match'} · ready</div>
        <div className="mt-4 animate-pulse text-4xl font-black uppercase tracking-[0.2em] text-amber-400 sm:text-5xl">Click to play</div>
        <div className="mt-6 text-xs text-zinc-400">WASD move · Mouse aim and shoot · Esc menu</div>
      </button>
    );
  }
  return (
    <div className="pointer-events-none absolute inset-0 z-[80] flex flex-col items-center justify-center bg-zinc-950">
      <div className="mb-6 text-xs font-semibold uppercase tracking-[0.5em] text-zinc-500">{label}</div>
      <div className="h-[2px] w-72 overflow-hidden bg-white/10">
        <div className="h-full bg-amber-400 transition-[width] duration-200" style={{ width: `${Math.round(progress)}%` }} />
      </div>
      <div className="mt-3 font-mono text-xs text-zinc-500">{Math.round(progress)}%</div>
    </div>
  );
}

const MODE_NAMES: Record<string, string> = { SD: 'Search & Destroy', TDM: 'Team Deathmatch', CTF: 'Capture the Flag', DM: 'Deathmatch' };

export default function GameView() {
  const config = useGame(s => s.config);
  const quality = useGame(s => s.settings.quality);
  if (!config) return null;
  const map = config.map;
  const q = QUALITY[quality];
  return (
    <div id="game-root" className="fixed inset-0 select-none overflow-hidden bg-black" onContextMenu={e => e.preventDefault()}>
      <BrowserGuard />
      <Canvas
        key={quality}
        shadows={q.shadows > 0 ? 'soft' : false}
        dpr={[Math.min(0.75, q.dpr), Math.min(q.dpr, typeof window !== 'undefined' ? window.devicePixelRatio : 1)]}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        camera={{ fov: 78, near: 0.05, far: 600, position: [0, 2, 0] }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
        onPointerDown={requestLock}
      >
        <Suspense fallback={null}>
          <Atmosphere quality={quality} />
          <Village map={map} quality={quality} />
          <Objectives map={map} />
          <Players />
        </Suspense>
        <LocalPlayer map={map} />
        <Effects />
        <ViewModelLayer />
        <PostFX quality={quality} withViewModel />
        <DebugHook />
      </Canvas>
      <Hud map={map} />
      <LoadingOverlay />
    </div>
  );
}
