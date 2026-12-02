'use client';

import { useEffect, useState } from 'react';
import { local } from '../../lib/local';
import { useGame } from '../../lib/store';

/** Red arcs pointing toward whoever is shooting at us, plus a low-health vignette. */
export default function DamageIndicator() {
  const damage = useGame(s => s.damage);
  const health = useGame(s => s.me?.health ?? 100);
  const alive = useGame(s => !!s.me?.alive);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (damage.length === 0) return;
    const id = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(id);
  }, [damage.length]);

  if (!alive) return null;
  return (
    <div className="pointer-events-none absolute inset-0">
      {health < 40 && (
        <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 ${200 - health * 3}px rgba(220,38,38,${0.55 - health / 100})` }} />
      )}
      {damage.map(d => {
        const dx = d.x - local.position.x;
        const dz = d.z - local.position.z;
        const toward = Math.atan2(-dx, -dz);
        const rel = toward - local.yaw;
        const opacity = Math.max(0, 1 - (now - d.at) / 1200);
        return (
          <div
            key={d.id}
            className="absolute left-1/2 top-1/2 h-0 w-0"
            style={{ transform: `rotate(${-rel}rad)`, opacity }}
          >
            <div
              className="absolute -left-16 -top-[150px] h-10 w-32 rounded-t-full border-t-[6px] border-red-500"
              style={{ filter: 'drop-shadow(0 0 6px rgba(239,68,68,0.9))' }}
            />
          </div>
        );
      })}
    </div>
  );
}
