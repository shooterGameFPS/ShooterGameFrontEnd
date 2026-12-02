'use client';

import { useGame } from '../../lib/store';
import { weaponSprite } from '../../lib/weapons';
import { TEAM_TEXT } from './usePoll';

export default function KillFeed() {
  const feed = useGame(s => s.feed);
  const me = useGame(s => s.playerId);
  return (
    <div className="pointer-events-none absolute right-4 top-4 flex flex-col items-end gap-1">
      {feed.map(({ id, kill }) => {
        const involved = kill.killerId === me || kill.victimId === me;
        return (
          <div
            key={id}
            className={`flex items-center gap-2 rounded-md px-2.5 py-1 text-sm font-semibold backdrop-blur ${
              involved ? 'border border-red-500/70 bg-black/70' : 'bg-black/50'
            }`}
          >
            {kill.killerName && <span className={TEAM_TEXT[kill.killerTeam ?? 'NONE']}>{kill.killerName}</span>}
            {kill.assisterName && <span className="text-xs text-zinc-400">+ {kill.assisterName}</span>}
            {kill.weapon === 'C4' ? (
              <span className="text-xs font-black text-red-400">💥</span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- tiny sprite
              <img src={weaponSprite(kill.weapon)} alt={kill.weapon} className="h-4 w-auto max-w-14 object-contain [image-rendering:pixelated]" />
            )}
            {kill.headshot && <span className="text-xs text-amber-300" title="Headshot">◎</span>}
            <span className={TEAM_TEXT[kill.victimTeam]}>{kill.victimName}</span>
          </div>
        );
      })}
    </div>
  );
}
