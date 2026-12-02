'use client';

import { useGame } from '../../lib/store';
import type { PlayerView, Team } from '../../lib/types';

function Table({ players, title, color, showMoney }: { players: PlayerView[]; title?: string; color: string; showMoney: boolean }) {
  const me = useGame(s => s.playerId);
  const hostId = useGame(s => s.room?.hostId);
  const sorted = [...players].sort((a, b) => b.score - a.score || b.kills - a.kills);
  return (
    <div className="flex-1">
      {title && <div className={`mb-2 text-lg font-black tracking-widest ${color}`}>{title}</div>}
      <table className="w-full text-sm">
        <thead className="text-[11px] uppercase tracking-wider text-zinc-400">
          <tr className="border-b border-white/10">
            <th className="py-1 text-left font-semibold">Player</th>
            {showMoney && <th className="font-semibold">$</th>}
            <th className="font-semibold">K</th>
            <th className="font-semibold">D</th>
            <th className="font-semibold">A</th>
            <th className="font-semibold">Score</th>
            <th className="font-semibold">Ping</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(p => (
            <tr key={p.id} className={`border-b border-white/5 ${p.id === me ? 'bg-amber-400/10' : ''} ${p.alive ? '' : 'text-zinc-500'}`}>
              <td className="max-w-40 truncate py-1.5 font-semibold">
                {p.name}
                {p.bot && <span className="ml-1 text-[10px] text-zinc-500">BOT</span>}
                {p.id === hostId && <span className="ml-1 text-[10px] text-amber-400">HOST</span>}
                {p.hasBomb && showMoney && <span className="ml-1 text-[10px] text-red-400">BOMB</span>}
                {p.carryingFlag && <span className="ml-1 text-[10px] text-amber-300">FLAG</span>}
              </td>
              {showMoney && <td className="text-center font-mono text-emerald-300">{p.money}</td>}
              <td className="text-center font-mono">{p.kills}</td>
              <td className="text-center font-mono">{p.deaths}</td>
              <td className="text-center font-mono">{p.assists}</td>
              <td className="text-center font-mono">{p.score}</td>
              <td className="text-center font-mono text-zinc-400">{p.bot ? 'BOT' : p.ping}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Scoreboard({ force = false }: { force?: boolean }) {
  const visible = useGame(s => s.ui.scoreboard);
  const room = useGame(s => s.room);
  const config = useGame(s => s.config);
  const myTeam = useGame(s => s.me?.team);
  if ((!visible && !force) || !room) return null;
  const team = (t: Team) => room.players.filter(p => p.team === t);
  const modeLabel = config?.modes.find(m => m.id === room.mode)?.label ?? room.mode;
  return (
    <div className={`pointer-events-none ${force ? '' : 'absolute inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-[2px]'}`}>
      <div className="w-[min(960px,94vw)] rounded-2xl border border-white/10 bg-zinc-950/90 p-6 shadow-2xl">
        <div className="mb-4 flex items-baseline justify-between">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500">{room.name} · {config?.map.name}</div>
            <div className="text-2xl font-black">{modeLabel}</div>
          </div>
          {room.mode !== 'DM' && (
            <div className="font-mono text-3xl font-black">
              <span className="text-red-400">{room.teamScores.RED}</span>
              <span className="mx-2 text-zinc-500">:</span>
              <span className="text-sky-400">{room.teamScores.BLUE}</span>
            </div>
          )}
        </div>
        {room.mode === 'DM' ? (
          <Table players={room.players} color="" showMoney={false} />
        ) : (
          <div className="flex flex-col gap-6 md:flex-row">
            <Table players={team('RED')} title={`RED${room.mode === 'SD' ? (room.attackingTeam === 'RED' ? ' · ATTACK' : ' · DEFENSE') : ''}`}
              color="text-red-400" showMoney={room.mode === 'SD' && myTeam === 'RED'} />
            <Table players={team('BLUE')} title={`BLUE${room.mode === 'SD' ? (room.attackingTeam === 'BLUE' ? ' · ATTACK' : ' · DEFENSE') : ''}`}
              color="text-sky-400" showMoney={room.mode === 'SD' && myTeam === 'BLUE'} />
          </div>
        )}
      </div>
    </div>
  );
}
