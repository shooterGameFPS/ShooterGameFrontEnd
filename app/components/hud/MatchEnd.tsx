'use client';

import { useGame } from '../../lib/store';
import Scoreboard from './Scoreboard';
import { formatTime } from './usePoll';

export default function MatchEnd() {
  const room = useGame(s => s.room);
  const me = useGame(s => s.me);
  if (!room || room.phase !== 'MATCH_END') return null;
  const winnerPlayer = room.players.find(p => p.id === room.winnerPlayerId);
  const won = room.winnerTeam ? room.winnerTeam === me?.team : room.winnerPlayerId === me?.id;
  const title = room.winnerTeam
    ? `${room.winnerTeam === 'RED' ? 'Red' : 'Blue'} team wins`
    : winnerPlayer
      ? `${winnerPlayer.name} wins`
      : 'Draw';
  const color = room.winnerTeam === 'RED' ? 'text-red-400' : room.winnerTeam === 'BLUE' ? 'text-sky-400' : 'text-amber-300';
  const mvp = [...room.players].sort((a, b) => b.score - a.score || b.kills - a.kills)[0];

  return (
    <div className="absolute inset-0 z-[55] flex flex-col items-center justify-center gap-6 bg-black/75 p-4 backdrop-blur">
      <div className="text-center">
        <div className="text-sm font-bold uppercase tracking-[0.4em] text-zinc-400">{won ? 'Victory' : 'Match over'}</div>
        <div className={`text-6xl font-black ${color}`}>{title}</div>
        {mvp && (
          <div className="mt-2 text-zinc-300">
            MVP <span className="font-bold text-amber-300">{mvp.name}</span> · {mvp.kills} kills · {mvp.score} pts
          </div>
        )}
      </div>
      <Scoreboard force />
      <div className="text-sm text-zinc-400">Back to the lobby in {formatTime(room.phaseTimeLeft)}</div>
    </div>
  );
}
