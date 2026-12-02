'use client';

import { useEffect, useRef } from 'react';
import { effects } from '../../lib/effects';
import { local } from '../../lib/local';
import { useGame } from '../../lib/store';
import type { GameMap } from '../../lib/types';
import { rendered } from '../game/Players';

const TEAM_COLOR = { RED: '#f87171', BLUE: '#60a5fa', NONE: '#d4d4d8' } as const;

/** North-up radar. Shows teammates, objectives and enemies who fired in the last moments. */
export default function Minimap({ map }: { map: GameMap }) {
  const big = useGame(s => s.ui.bigMap);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = big ? 560 : 200;

  useEffect(() => {
    const draw = () => {
      const c = canvas.current;
      const st = useGame.getState();
      const room = st.room;
      if (!c || !room) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      if (c.width !== size * dpr) {
        c.width = c.height = size * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const scale = size / map.size;
      const sx = (x: number) => (x + map.size / 2) * scale;
      const sz = (z: number) => (z + map.size / 2) * scale;

      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = 'rgba(10,12,14,0.78)';
      ctx.fillRect(0, 0, size, size);

      if (room.mode === 'SD') {
        ctx.font = `bold ${big ? 26 : 12}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const zone of map.bombSites) {
          ctx.fillStyle = 'rgba(250,204,21,0.18)';
          ctx.fillRect(sx(zone.minX), sz(zone.minZ), (zone.maxX - zone.minX) * scale, (zone.maxZ - zone.minZ) * scale);
          ctx.fillStyle = '#facc15';
          ctx.fillText(zone.name, sx((zone.minX + zone.maxX) / 2), sz((zone.minZ + zone.maxZ) / 2));
        }
      }
      for (const b of map.boxes) {
        ctx.fillStyle = b.material === 'CRATE' ? '#7c5a3a' : '#6b7280';
        ctx.fillRect(sx(b.minX), sz(b.minZ), (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale);
      }

      const me = st.me;
      const dot = (x: number, z: number, color: string, r: number) => {
        ctx.beginPath();
        ctx.arc(sx(x), sz(z), r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
      };
      const r = big ? 6 : 3.5;

      if (room.mode === 'CTF') {
        for (const f of room.flags) {
          ctx.fillStyle = f.team === 'RED' ? '#ef4444' : '#3b82f6';
          ctx.fillRect(sx(f.x) - r, sz(f.z) - r * 1.6, r * 1.2, r * 1.6);
        }
      }
      const bomb = room.bomb;
      const seeBomb = bomb.status === 'PLANTED' || (bomb.status === 'DROPPED' && me?.team === room.attackingTeam);
      if (room.mode === 'SD' && seeBomb) {
        ctx.fillStyle = Date.now() % 600 < 300 ? '#ef4444' : '#fca5a5';
        ctx.fillRect(sx(bomb.x) - r, sz(bomb.z) - r, r * 2, r * 2);
      }

      const now = performance.now();
      for (const p of room.players) {
        if (!p.alive || p.id === me?.id) continue;
        const pos = rendered.get(p.id) ?? p;
        const ally = room.mode !== 'DM' && p.team === me?.team;
        const spotted = now - (effects.muzzle.get(p.id) ?? -1e9) < 1500;
        if (ally) dot(pos.x, pos.z, TEAM_COLOR[p.team], r);
        else if (spotted) dot(pos.x, pos.z, '#ef4444', r * 0.9);
        if (ally && p.hasBomb) {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(sx(pos.x) + r, sz(pos.z) - r, r, r);
        }
      }

      if (me?.alive) {
        const x = sx(local.position.x), z = sz(local.position.z);
        ctx.save();
        ctx.translate(x, z);
        ctx.rotate(-local.yaw);
        ctx.beginPath();
        const a = big ? 11 : 7;
        ctx.moveTo(0, -a);
        ctx.lineTo(a * 0.65, a * 0.7);
        ctx.lineTo(0, a * 0.35);
        ctx.lineTo(-a * 0.65, a * 0.7);
        ctx.closePath();
        ctx.fillStyle = '#fde68a';
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.stroke();
        ctx.restore();
      }
    };
    draw();
    const id = setInterval(draw, 80);
    return () => clearInterval(id);
  }, [big, map, size]);

  return (
    <div
      className={
        big
          ? 'pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl border-2 border-white/30 shadow-2xl'
          : 'pointer-events-none absolute left-4 top-4 overflow-hidden rounded-lg border border-white/20'
      }
      style={{ width: size, height: size }}
    >
      <canvas ref={canvas} style={{ width: size, height: size }} />
    </div>
  );
}
