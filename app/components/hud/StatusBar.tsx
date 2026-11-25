'use client';

import { useGame, weaponDef } from '../../lib/store';
import { weaponSprite } from '../../lib/weapons';

export default function StatusBar() {
  const me = useGame(s => s.me);
  const mode = useGame(s => s.room?.mode);
  if (!me || !me.alive) return null;
  const active = me.slots.find(s => s.slot === me.activeSlot);
  const def = weaponDef(me.weapon);
  const melee = def?.category === 'MELEE';
  const lowHealth = me.health <= 25;
  const lowAmmo = def && !melee && active && active.magazine <= Math.ceil(def.magazine / 4);

  return (
    <>
      <div className="pointer-events-none absolute bottom-4 left-4 flex items-end gap-3">
        <div className="rounded-xl bg-black/55 px-4 py-2 backdrop-blur">
          <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Health</div>
          <div className={`font-mono text-4xl font-black ${lowHealth ? 'animate-pulse text-red-500' : 'text-white'}`}>{me.health}</div>
          <div className="mt-1 h-1.5 w-32 overflow-hidden rounded bg-white/10">
            <div className={`h-full ${lowHealth ? 'bg-red-500' : 'bg-emerald-400'}`} style={{ width: `${me.health}%` }} />
          </div>
        </div>
        <div className="rounded-xl bg-black/55 px-4 py-2 backdrop-blur">
          <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Armor {me.helmet && '+ helmet'}</div>
          <div className="font-mono text-4xl font-black text-sky-200">{me.armor}</div>
          <div className="mt-1 h-1.5 w-24 overflow-hidden rounded bg-white/10">
            <div className="h-full bg-sky-400" style={{ width: `${me.armor}%` }} />
          </div>
        </div>
        {mode === 'SD' && (
          <div className="rounded-xl bg-black/55 px-4 py-2 backdrop-blur">
            <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Money</div>
            <div className="font-mono text-3xl font-black text-emerald-300">${me.money}</div>
            <div className="flex gap-2 text-[10px] font-bold uppercase">
              {me.hasBomb && <span className="text-red-400">● Bomb</span>}
              {me.defuseKit && <span className="text-sky-300">● Kit</span>}
            </div>
          </div>
        )}
        {me.carryingFlag && (
          <div className="animate-pulse rounded-xl bg-amber-500/80 px-4 py-3 text-sm font-black text-black">
            YOU HAVE THE FLAG — RETURN TO BASE
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-4 right-4 flex flex-col items-end gap-2">
        <div className="flex flex-col items-end gap-1">
          {[1, 2, 3].map(n => {
            const s = me.slots.find(x => x.slot === n);
            if (!s) return null;
            const isActive = n === me.activeSlot;
            return (
              <div key={n} className={`flex items-center gap-2 rounded-md px-2 py-0.5 text-xs ${isActive ? 'bg-amber-400/25 text-amber-200' : 'bg-black/40 text-zinc-400'}`}>
                <span className="font-mono">{n}</span>
                <span className="font-semibold">{weaponDef(s.weapon)?.label ?? s.weapon}</span>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 rounded-xl bg-black/55 px-4 py-2 backdrop-blur">
          {/* eslint-disable-next-line @next/next/no-img-element -- pixel-art sprite, no optimisation needed */}
          <img src={weaponSprite(me.weapon)} alt="" className="h-12 w-auto max-w-40 object-contain [image-rendering:pixelated]" />
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">{def?.label}</div>
            {melee ? (
              <div className="font-mono text-3xl font-black text-white">∞</div>
            ) : (
              <div className="font-mono font-black text-white">
                <span className={`text-4xl ${lowAmmo ? 'text-amber-400' : ''}`}>{active?.magazine ?? 0}</span>
                <span className="text-lg text-zinc-400"> / {active?.reserve ?? 0}</span>
              </div>
            )}
            {me.reloadLeft > 0 && <div className="text-xs font-bold text-amber-300">RELOADING…</div>}
          </div>
        </div>
      </div>
    </>
  );
}
