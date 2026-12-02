import * as THREE from 'three';

/** Procedurally drawn effect textures (no image files needed). */

const cache = new Map<string, THREE.Texture>();

function make(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

/** Star-shaped muzzle flash. */
export const flashTexture = () => make('flash', 128, (ctx, s) => {
  const c = s / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255,255,240,1)');
  g.addColorStop(0.2, 'rgba(255,210,120,0.95)');
  g.addColorStop(0.5, 'rgba(255,120,30,0.35)');
  g.addColorStop(1, 'rgba(255,80,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  const spikes = 7;
  for (let i = 0; i <= spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? c * (0.75 + Math.random() * 0.25) : c * 0.22;
    ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
  }
  ctx.fill();
});

/** Soft smoke / dust puff. */
export const smokeTexture = () => make('smoke', 128, (ctx, s) => {
  const c = s / 2;
  for (let i = 0; i < 26; i++) {
    const x = c + (Math.random() - 0.5) * s * 0.4;
    const y = c + (Math.random() - 0.5) * s * 0.4;
    const r = s * (0.12 + Math.random() * 0.22);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
});

export const sparkTexture = () => make('spark', 32, (ctx, s) => {
  const c = s / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255,255,220,1)');
  g.addColorStop(0.35, 'rgba(255,190,80,0.8)');
  g.addColorStop(1, 'rgba(255,120,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
});

/** Bullet hole with cracked rim. */
export const holeTexture = () => make('hole', 64, (ctx, s) => {
  const c = s / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(10,8,6,1)');
  g.addColorStop(0.25, 'rgba(25,20,16,0.95)');
  g.addColorStop(0.45, 'rgba(60,52,44,0.6)');
  g.addColorStop(1, 'rgba(90,80,70,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(20,16,12,0.6)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * s * 0.12, c + Math.sin(a) * s * 0.12);
    ctx.lineTo(c + Math.cos(a) * s * (0.3 + Math.random() * 0.15), c + Math.sin(a) * s * (0.3 + Math.random() * 0.15));
    ctx.stroke();
  }
});

export const bloodTexture = () => make('blood', 64, (ctx, s) => {
  const c = s / 2;
  for (let i = 0; i < 14; i++) {
    const x = c + (Math.random() - 0.5) * s * 0.5;
    const y = c + (Math.random() - 0.5) * s * 0.5;
    const r = s * (0.08 + Math.random() * 0.18);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(120,8,8,0.55)');
    g.addColorStop(1, 'rgba(80,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
});
