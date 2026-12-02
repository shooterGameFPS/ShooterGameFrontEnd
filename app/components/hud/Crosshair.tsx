'use client';

import { useEffect, useRef } from 'react';
import { local } from '../../lib/local';
import { useGame, weaponDef } from '../../lib/store';

/** Dynamic crosshair (gap follows spread), hitmarker and sniper scope. */
export default function Crosshair() {
  const color = useGame(s => s.settings.crosshairColor);
  const alive = useGame(s => !!s.me?.alive);
  const weapon = useGame(s => s.me?.weapon);
  const hitmarker = useGame(s => s.hitmarker);
  const root = useRef<HTMLDivElement>(null);
  const scope = useRef<HTMLDivElement>(null);
  const hit = useRef<HTMLDivElement>(null);
  const def = weaponDef(weapon);

  useEffect(() => {
    let frame = 0;
    const loop = () => {
      if (root.current) {
        const gap = 3 + Math.min(60, local.spread * 520);
        root.current.style.setProperty('--gap', `${gap}px`);
        root.current.style.display = local.scoped ? 'none' : 'block';
      }
      if (scope.current) scope.current.style.display = local.scoped ? 'block' : 'none';
      if (hit.current) {
        const hm = useGame.getState().hitmarker;
        const age = hm ? Date.now() - hm.at : 1e9;
        hit.current.style.opacity = age < 220 ? String(1 - age / 220) : '0';
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  if (!alive) return null;
  const hitColor = hitmarker?.kill ? '#ef4444' : hitmarker?.headshot ? '#facc15' : '#ffffff';
  const line = 'absolute bg-current shadow-[0_0_2px_rgba(0,0,0,0.9)]';

  return (
    <>
      <div ref={root} className="pointer-events-none absolute left-1/2 top-1/2" style={{ color }}>
        {def?.category === 'MELEE' ? (
          <div className="absolute -left-[2px] -top-[2px] h-1 w-1 rounded-full bg-current" />
        ) : (
          <>
            <div className={line} style={{ width: 2, height: 8, left: -1, bottom: 'var(--gap)' }} />
            <div className={line} style={{ width: 2, height: 8, left: -1, top: 'var(--gap)' }} />
            <div className={line} style={{ width: 8, height: 2, top: -1, right: 'var(--gap)' }} />
            <div className={line} style={{ width: 8, height: 2, top: -1, left: 'var(--gap)' }} />
            <div className="absolute -left-px -top-px h-0.5 w-0.5 bg-current" />
          </>
        )}
      </div>
      <div ref={hit} className="pointer-events-none absolute left-1/2 top-1/2 opacity-0" style={{ color: hitColor }}>
        {[45, 135, 225, 315].map(a => (
          <div key={a} className="absolute h-0.5 w-2.5 bg-current" style={{ transform: `rotate(${a}deg) translateX(7px)`, transformOrigin: '0 50%' }} />
        ))}
      </div>
      <div ref={scope} className="pointer-events-none absolute inset-0" style={{ display: 'none' }}>
        <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at center, transparent 0, transparent 34vh, #000 34.3vh)' }} />
        <div className="absolute left-0 right-0 top-1/2 h-px bg-black" />
        <div className="absolute bottom-0 top-0 left-1/2 w-px bg-black" />
      </div>
    </>
  );
}
