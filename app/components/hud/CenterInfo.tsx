'use client';

import { local } from '../../lib/local';
import { useGame, weaponDef } from '../../lib/store';
import { keyLabel } from '../../lib/settings';
import { usePoll } from './usePoll';

function Announcements() {
  const list = useGame(s => s.announcements);
  const a = list[list.length - 1];
  if (!a) return null;
  return (
    <div key={a.id} className="pointer-events-none absolute left-1/2 top-[22%] -translate-x-1/2 text-center animate-[fadein_0.25s_ease-out]">
      <div className="text-4xl font-black uppercase tracking-wide drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]" style={{ color: a.color }}>
        {a.title}
      </div>
      {a.subtitle && <div className="mt-1 text-base font-semibold text-zinc-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">{a.subtitle}</div>}
    </div>
  );
}

function ProgressBar({ label, progress, color }: { label: string; progress: number; color: string }) {
  return (
    <div className="w-72">
      <div className="mb-1 text-center text-sm font-black tracking-widest text-white drop-shadow">{label}</div>
      <div className="h-3 overflow-hidden rounded-full border border-white/30 bg-black/60">
        <div className="h-full transition-[width] duration-75" style={{ width: `${Math.round(progress * 100)}%`, background: color }} />
      </div>
    </div>
  );
}

function ObjectiveHints() {
  const room = useGame(s => s.room);
  const me = useGame(s => s.me);
  const config = useGame(s => s.config);
  const kb = useGame(s => s.settings.keybinds);
  const pos = usePoll(() => `${local.position.x.toFixed(1)},${local.position.z.toFixed(1)}`, 8);
  if (!room || !me || !me.alive || !config) return null;
  const [x, z] = pos.split(',').map(Number);
  const bomb = room.bomb;
  let content: React.ReactNode = null;

  if (room.mode === 'SD') {
    if (bomb.planterId === me.id) {
      content = <ProgressBar label="PLANTING BOMB" progress={bomb.plantProgress} color="#f59e0b" />;
    } else if (bomb.defuserId === me.id) {
      content = <ProgressBar label={me.defuseKit ? 'DEFUSING (KIT)' : 'DEFUSING'} progress={bomb.defuseProgress} color="#38bdf8" />;
    } else if (bomb.defuserId && me.team !== room.attackingTeam) {
      content = <div className="text-sm font-bold text-sky-300">A teammate is defusing…</div>;
    } else if (room.phase === 'BUY') {
      content = <div className="rounded bg-black/50 px-3 py-1 text-sm font-bold text-amber-300">Press {keyLabel(kb.buy)} to buy equipment</div>;
    } else if (room.phase === 'LIVE' && me.hasBomb) {
      const inSite = config.map.bombSites.find(s => x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ);
      content = inSite
        ? <div className="rounded bg-black/50 px-3 py-1 text-sm font-bold text-amber-300">Hold {keyLabel(kb.interact)} to plant at site {inSite.name}</div>
        : <div className="rounded bg-black/40 px-3 py-1 text-xs font-semibold text-zinc-300">You carry the bomb — plant it at site A or B ({keyLabel(kb.drop)} to drop)</div>;
    } else if (room.phase === 'LIVE' && bomb.status === 'PLANTED' && me.team !== room.attackingTeam) {
      const d = Math.hypot(x - bomb.x, z - bomb.z);
      if (d < config.rules.defuseRange) {
        content = <div className="rounded bg-black/50 px-3 py-1 text-sm font-bold text-sky-300">Hold {keyLabel(kb.interact)} to defuse</div>;
      }
    }
  } else if (me.spawnProtected) {
    content = <div className="rounded bg-black/40 px-3 py-1 text-xs font-semibold text-amber-200">Spawn protection — press {keyLabel(kb.buy)} to change loadout</div>;
  }
  if (!content) return null;
  return <div className="pointer-events-none absolute left-1/2 top-[62%] -translate-x-1/2">{content}</div>;
}

function DeathOverlay() {
  const me = useGame(s => s.me);
  const room = useGame(s => s.room);
  const killer = useGame(s => s.killer);
  if (!me || me.alive || !room || room.phase === 'MATCH_END') return null;
  const spectating = room.players.filter(p => p.alive && p.id !== me.id && (room.mode === 'DM' || p.team === me.team));
  const watched = spectating.length > 0 && (room.mode === 'SD' || me.respawnIn === 0)
    ? spectating[((local.spectateIndex % spectating.length) + spectating.length) % spectating.length]
    : null;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-24 flex flex-col items-center gap-2">
      {killer && (
        <div className="rounded-lg bg-black/60 px-4 py-2 text-sm text-zinc-200">
          Killed by <span className="font-bold text-red-400">{killer.name}</span> · {weaponDef(killer.weapon)?.label ?? killer.weapon}
          {killer.headshot && <span className="ml-1 text-amber-300">(headshot)</span>}
        </div>
      )}
      {me.respawnIn > 0 ? (
        <div className="text-2xl font-black text-white drop-shadow">Respawning in {Math.ceil(me.respawnIn / 1000)}</div>
      ) : room.mode === 'SD' ? (
        <div className="text-lg font-bold text-zinc-200 drop-shadow">
          {watched ? <>Spectating <span className="text-amber-300">{watched.name}</span> · click to switch</> : 'Waiting for the next round'}
        </div>
      ) : null}
    </div>
  );
}

export default function CenterInfo() {
  return (
    <>
      <Announcements />
      <ObjectiveHints />
      <DeathOverlay />
    </>
  );
}
