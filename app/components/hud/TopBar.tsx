'use client';

import { useGame } from '../../lib/store';
import type { FlagView } from '../../lib/types';
import { formatTime } from './usePoll';

function FlagIcon({ flag }: { flag?: FlagView }) {
  if (!flag) return null;
  const color = flag.team === 'RED' ? 'bg-red-500' : 'bg-sky-500';
  const label = flag.status === 'HOME' ? 'Home' : flag.status === 'CARRIED' ? 'Taken' : `Dropped ${Math.ceil(flag.returnIn / 1000)}s`;
  return (
    <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-zinc-300">
      <span className={`inline-block h-3 w-2 ${color} ${flag.status !== 'HOME' ? 'animate-pulse' : ''}`} />
      {label}
    </div>
  );
}

export default function TopBar() {
  const room = useGame(s => s.room);
  const me = useGame(s => s.me);
  if (!room) return null;
  const { mode, phase } = room;
  const red = room.teamScores.RED;
  const blue = room.teamScores.BLUE;
  const planted = room.bomb.status === 'PLANTED';

  let center: React.ReactNode;
  if (mode === 'SD') {
    const label = phase === 'BUY' ? 'BUY TIME' : phase === 'ROUND_END' ? 'ROUND OVER' : `ROUND ${room.round}`;
    center = planted ? (
      <div className="text-center">
        <div className="text-[10px] font-black tracking-[0.3em] text-red-400">BOMB · SITE {room.bomb.site}</div>
        <div className="animate-pulse font-mono text-3xl font-black text-red-500">{formatTime(room.bomb.timeLeft)}</div>
      </div>
    ) : (
      <div className="text-center">
        <div className="text-[10px] font-black tracking-[0.3em] text-zinc-400">{label}</div>
        <div className={`font-mono text-3xl font-black ${phase === 'BUY' ? 'text-amber-300' : 'text-white'}`}>{formatTime(room.phaseTimeLeft)}</div>
      </div>
    );
  } else {
    center = (
      <div className="text-center">
        <div className="text-[10px] font-black tracking-[0.3em] text-zinc-400">
          {mode === 'DM' ? 'DEATHMATCH' : mode === 'TDM' ? 'TEAM DEATHMATCH' : 'CAPTURE THE FLAG'} · {room.settings.scoreLimit}
        </div>
        <div className="font-mono text-3xl font-black text-white">{formatTime(room.matchTimeLeft)}</div>
      </div>
    );
  }

  if (mode === 'DM') {
    const sorted = [...room.players].sort((a, b) => b.kills - a.kills);
    const leader = sorted[0];
    const place = me ? sorted.findIndex(p => p.id === me.id) + 1 : 0;
    return (
      <div className="pointer-events-none absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-4 rounded-xl bg-black/55 px-5 py-2 backdrop-blur">
        <div className="w-32 text-right">
          <div className="text-[10px] uppercase text-zinc-400">Leader</div>
          <div className="truncate text-sm font-bold text-amber-300">{leader?.name} · {leader?.kills}</div>
        </div>
        {center}
        <div className="w-32">
          <div className="text-[10px] uppercase text-zinc-400">You · #{place}</div>
          <div className="text-sm font-bold text-white">{me?.kills ?? 0} kills</div>
        </div>
      </div>
    );
  }

  const attackSide = (team: 'RED' | 'BLUE') =>
    mode === 'SD' ? <div className="text-[10px] font-bold uppercase text-zinc-400">{room.attackingTeam === team ? 'Attack' : 'Defense'}</div> : null;
  const alive = (team: 'RED' | 'BLUE') => room.players.filter(p => p.team === team && p.alive).length;

  return (
    <div className="pointer-events-none absolute left-1/2 top-3 flex -translate-x-1/2 items-stretch gap-3">
      <div className="flex min-w-24 flex-col items-center justify-center rounded-xl bg-red-950/70 px-4 py-1 backdrop-blur">
        <div className="text-3xl font-black text-red-400">{red}</div>
        {attackSide('RED')}
        {mode === 'CTF' && <FlagIcon flag={room.flags.find(f => f.team === 'RED')} />}
        {mode === 'SD' && <div className="text-[10px] text-red-200/70">{alive('RED')} alive</div>}
      </div>
      <div className="flex items-center rounded-xl bg-black/60 px-5 py-1 backdrop-blur">{center}</div>
      <div className="flex min-w-24 flex-col items-center justify-center rounded-xl bg-sky-950/70 px-4 py-1 backdrop-blur">
        <div className="text-3xl font-black text-sky-400">{blue}</div>
        {attackSide('BLUE')}
        {mode === 'CTF' && <FlagIcon flag={room.flags.find(f => f.team === 'BLUE')} />}
        {mode === 'SD' && <div className="text-[10px] text-sky-200/70">{alive('BLUE')} alive</div>}
      </div>
    </div>
  );
}
