'use client';

import { net } from '../../lib/net';
import { setUi, useGame } from '../../lib/store';
import type { WeaponCategory, WeaponDef } from '../../lib/types';
import { CATEGORY_LABEL, weaponSprite } from '../../lib/weapons';
import { requestLock } from '../game/GameView';

const COLUMNS: WeaponCategory[][] = [['PISTOL'], ['SMG', 'SHOTGUN'], ['RIFLE', 'SNIPER']];

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-10 text-[9px] uppercase text-zinc-500">{label}</span>
      <div className="h-1 flex-1 rounded bg-white/10">
        <div className="h-full rounded bg-amber-400" style={{ width: `${Math.round(Math.min(1, value) * 100)}%` }} />
      </div>
    </div>
  );
}

export function closeBuyMenu() {
  setUi({ buyOpen: false });
  requestLock();
}

export default function BuyMenu() {
  const open = useGame(s => s.ui.buyOpen);
  const me = useGame(s => s.me);
  const room = useGame(s => s.room);
  const config = useGame(s => s.config);
  if (!open || !me || !room || !config) return null;

  const economy = room.mode === 'SD';
  const attacking = me.team === room.attackingTeam;
  const sideOk = (side: string) => !economy || side === 'ANY' || (side === 'ATTACK' ? attacking : !attacking);
  const owned = (id: string) => me.slots.some(s => s.weapon === id);
  const buy = (item: string) => net.send('/game/buy', { item });

  const card = (w: WeaponDef) => {
    const allowed = sideOk(w.side);
    const affordable = !economy || me.money >= w.price;
    const disabled = !allowed || !affordable || owned(w.id);
    return (
      <button
        key={w.id}
        disabled={disabled}
        onClick={() => buy(w.id)}
        className={`group flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors ${
          owned(w.id) ? 'border-emerald-400/60 bg-emerald-400/10' : 'border-white/10 bg-black/40 hover:border-amber-400/70 hover:bg-amber-400/10'
        } disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/10 disabled:hover:bg-black/40`}
      >
        <div className="flex h-14 items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- pixel-art sprite */}
          <img src={weaponSprite(w.id)} alt="" className="max-h-14 max-w-full object-contain [image-rendering:pixelated]" />
        </div>
        <div className="flex items-baseline justify-between">
          <span className="font-bold">{w.label}</span>
          {economy && <span className={`font-mono text-sm ${affordable ? 'text-emerald-300' : 'text-red-400'}`}>${w.price}</span>}
        </div>
        <Stat label="Dmg" value={(w.damage * w.pellets) / 120} />
        <Stat label="Rate" value={1 - w.fireIntervalMs / 1500} />
        <Stat label="Mag" value={w.magazine / 30} />
        {!allowed && <span className="text-[10px] font-bold uppercase text-red-400">{w.side === 'ATTACK' ? 'Attackers only' : 'Defenders only'}</span>}
        {owned(w.id) && <span className="text-[10px] font-bold uppercase text-emerald-300">Equipped</span>}
      </button>
    );
  };

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm" onMouseDown={e => e.stopPropagation()}>
      <div className="max-h-[92vh] w-[min(1100px,96vw)] overflow-y-auto rounded-2xl border border-white/10 bg-zinc-950/95 p-6 text-zinc-100 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500">{economy ? (attacking ? 'Attack side' : 'Defense side') : 'Free loadout'}</div>
            <h2 className="text-2xl font-black">{economy ? 'Buy menu' : 'Choose your loadout'}</h2>
            {!economy && <p className="text-xs text-zinc-400">Applied now while spawn-protected, otherwise on your next spawn.</p>}
          </div>
          <div className="flex items-center gap-4">
            {economy && <div className="font-mono text-3xl font-black text-emerald-300">${me.money}</div>}
            <button onClick={closeBuyMenu} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm hover:bg-white/10">
              Close
            </button>
          </div>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {COLUMNS.map(cats => (
            <div key={cats.join()} className="flex flex-col gap-3">
              {cats.map(cat => (
                <div key={cat}>
                  <div className="mb-2 text-xs font-bold uppercase tracking-widest text-zinc-400">{CATEGORY_LABEL[cat]}</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                    {config.weapons.filter(w => w.category === cat).map(card)}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
        {economy && (
          <div className="mt-6">
            <div className="mb-2 text-xs font-bold uppercase tracking-widest text-zinc-400">Equipment</div>
            <div className="flex flex-wrap gap-2">
              {config.equipment.map(e => {
                const allowed = sideOk(e.side);
                const price = e.id === 'HELMET' && me.armor >= 100 && !me.helmet ? 350 : e.price;
                const have = (e.id === 'KEVLAR' && me.armor >= 100) || (e.id === 'HELMET' && me.armor >= 100 && me.helmet) || (e.id === 'DEFUSE_KIT' && me.defuseKit);
                return (
                  <button
                    key={e.id}
                    disabled={!allowed || have || me.money < price}
                    onClick={() => buy(e.id)}
                    className="flex min-w-44 items-center justify-between gap-4 rounded-xl border border-white/10 bg-black/40 px-4 py-3 hover:border-amber-400/70 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span className="font-bold">{e.label}</span>
                    <span className="font-mono text-sm text-emerald-300">{have ? '✓' : `$${price}`}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
