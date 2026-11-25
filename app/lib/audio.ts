import type { WeaponCategory } from './types';

/**
 * Procedural sound effects with WebAudio. Everything is synthesized, so the game ships no
 * audio files. Positional sounds use a PannerNode against a listener synced to the camera.
 */
type Vec = { x: number; y: number; z: number };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let volume = 0.6;

function ensure(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Call from a user gesture so browsers allow playback. */
export function unlockAudio() {
  ensure();
}

export function setVolume(v: number) {
  volume = v;
  if (master) master.gain.value = v;
}

export function setListener(pos: Vec, forward: Vec) {
  if (!ctx) return;
  const l = ctx.listener;
  if (l.positionX) {
    const t = ctx.currentTime;
    l.positionX.setValueAtTime(pos.x, t);
    l.positionY.setValueAtTime(pos.y, t);
    l.positionZ.setValueAtTime(pos.z, t);
    l.forwardX.setValueAtTime(forward.x, t);
    l.forwardY.setValueAtTime(forward.y, t);
    l.forwardZ.setValueAtTime(forward.z, t);
    l.upX.setValueAtTime(0, t);
    l.upY.setValueAtTime(1, t);
    l.upZ.setValueAtTime(0, t);
  } else {
    l.setPosition(pos.x, pos.y, pos.z);
    l.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0);
  }
}

function output(at?: Vec): AudioNode | null {
  const c = ensure();
  if (!c || !master) return null;
  if (!at) return master;
  const panner = c.createPanner();
  panner.panningModel = 'equalpower';
  panner.distanceModel = 'inverse';
  panner.refDistance = 4;
  panner.maxDistance = 90;
  panner.rolloffFactor = 1.1;
  panner.positionX.value = at.x;
  panner.positionY.value = at.y;
  panner.positionZ.value = at.z;
  panner.connect(master);
  return panner;
}

function noise(dest: AudioNode, start: number, duration: number, filter: BiquadFilterType, freq: number,
  gain: number, q = 0.8, freqEnd?: number) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(freq, start);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, start + duration);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  src.connect(f).connect(g).connect(dest);
  src.start(start, Math.random() * 0.5);
  src.stop(start + duration + 0.02);
}

function tone(dest: AudioNode, start: number, duration: number, type: OscillatorType, freq: number, gain: number,
  freqEnd?: number) {
  const c = ctx!;
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, start + duration);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(g).connect(dest);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playShot(category: WeaponCategory, at?: Vec) {
  const out = output(at);
  if (!out || !ctx) return;
  const t = ctx.currentTime;
  switch (category) {
    case 'MELEE':
      noise(out, t, 0.18, 'bandpass', 2500, 0.35, 1.2, 900);
      break;
    case 'PISTOL':
      noise(out, t, 0.12, 'lowpass', 4200, 0.9);
      tone(out, t, 0.08, 'triangle', 260, 0.5, 90);
      break;
    case 'SMG':
      noise(out, t, 0.09, 'lowpass', 3600, 0.75);
      tone(out, t, 0.06, 'triangle', 220, 0.35, 80);
      break;
    case 'SHOTGUN':
      noise(out, t, 0.35, 'lowpass', 2400, 1.0);
      tone(out, t, 0.22, 'sine', 120, 0.8, 40);
      break;
    case 'RIFLE':
      noise(out, t, 0.16, 'lowpass', 3000, 0.95);
      tone(out, t, 0.12, 'sine', 160, 0.7, 50);
      break;
    case 'SNIPER':
      noise(out, t, 0.6, 'lowpass', 2000, 1.0);
      tone(out, t, 0.4, 'sine', 110, 0.9, 30);
      noise(out, t + 0.05, 0.5, 'bandpass', 600, 0.25, 0.5);
      break;
  }
}

export function playEmpty() {
  const out = output();
  if (!out || !ctx) return;
  tone(out, ctx.currentTime, 0.04, 'square', 1400, 0.08);
}

export function playReload() {
  const out = output();
  if (!out || !ctx) return;
  const t = ctx.currentTime;
  noise(out, t, 0.05, 'bandpass', 1800, 0.25, 2);
  noise(out, t + 0.35, 0.06, 'bandpass', 1300, 0.3, 2);
}

export function playHit(headshot: boolean, kill: boolean) {
  const out = output();
  if (!out || !ctx) return;
  const t = ctx.currentTime;
  if (headshot) {
    tone(out, t, 0.18, 'sine', 2400, 0.25);
    tone(out, t, 0.25, 'sine', 3600, 0.12);
  } else {
    tone(out, t, 0.05, 'square', 1700, 0.08);
  }
  if (kill) tone(out, t + 0.05, 0.2, 'triangle', 880, 0.18, 1320);
}

export function playHurt() {
  const out = output();
  if (!out || !ctx) return;
  noise(out, ctx.currentTime, 0.15, 'lowpass', 700, 0.5);
}

export function playFootstep(at?: Vec) {
  const out = output(at);
  if (!out || !ctx) return;
  noise(out, ctx.currentTime, 0.07, 'lowpass', 500 + Math.random() * 200, at ? 0.5 : 0.18);
}

export function playJumpLand() {
  const out = output();
  if (!out || !ctx) return;
  noise(out, ctx.currentTime, 0.1, 'lowpass', 400, 0.3);
}

export function playBeep(at?: Vec) {
  const out = output(at);
  if (!out || !ctx) return;
  tone(out, ctx.currentTime, 0.09, 'square', 2100, 0.18);
}

export function playExplosion(at?: Vec) {
  const out = output(at);
  if (!out || !ctx) return;
  const t = ctx.currentTime;
  noise(out, t, 2.2, 'lowpass', 1200, 1.2, 0.7, 60);
  tone(out, t, 1.2, 'sine', 70, 1.0, 25);
}

export function playClick() {
  const out = output();
  if (!out || !ctx) return;
  tone(out, ctx.currentTime, 0.03, 'square', 900, 0.05);
}

export function playJingle(kind: 'good' | 'bad' | 'neutral') {
  const out = output();
  if (!out || !ctx) return;
  const t = ctx.currentTime;
  const notes = kind === 'good' ? [523, 659, 784, 1046] : kind === 'bad' ? [440, 370, 311, 262] : [587, 587, 880];
  notes.forEach((f, i) => tone(out, t + i * 0.11, 0.22, 'triangle', f, 0.18));
}

export function playPlant() {
  const out = output();
  if (!out || !ctx) return;
  const t = ctx.currentTime;
  [0, 0.12, 0.24, 0.36].forEach(d => tone(out, t + d, 0.05, 'square', 1600, 0.06));
}
