'use client';

import { useState } from 'react';
import { net } from '../../lib/net';
import { setUi, useGame } from '../../lib/store';
import { DEV_TOOLS } from '../../lib/env';
import { keyLabel } from '../../lib/settings';
import { requestLock } from '../game/GameView';
import SettingsPanel from '../menu/SettingsPanel';
import { Button } from '../ui';

export default function PauseMenu() {
  const paused = useGame(s => s.ui.paused);
  const isHost = useGame(s => s.room?.hostId === s.playerId);
  const kb = useGame(s => s.settings.keybinds);
  const fullscreen = useGame(s => s.settings.fullscreen);
  const [settings, setSettings] = useState(false);
  if (!paused) return null;

  const resume = () => {
    setUi({ paused: false });
    requestLock();
  };

  const controls: [string, string][] = [
    ['Move', `${keyLabel(kb.forward)} ${keyLabel(kb.left)} ${keyLabel(kb.backward)} ${keyLabel(kb.right)}`],
    ['Jump / crouch / sprint', `${keyLabel(kb.jump)} / ${keyLabel(kb.crouch)} / ${keyLabel(kb.sprint)}`],
    ['Shoot / aim (hold)', 'Left / right mouse'],
    ['Weapons', '1 2 3 · wheel · Q last'],
    ['Reload', keyLabel(kb.reload)],
    ['Plant / defuse (hold)', keyLabel(kb.interact)],
    ['Drop bomb', keyLabel(kb.drop)],
    ['Buy / loadout', keyLabel(kb.buy)],
    ['Scoreboard / big map', `${keyLabel(kb.scoreboard)} / M`],
    ['Chat all / team', `${keyLabel(kb.chat)} / ${keyLabel(kb.teamChat)}`],
    DEV_TOOLS ? ['Camera (1st / 3rd / front) / debug', 'F5 / F3'] : ['Debug info', 'F3'],
  ];

  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={e => e.stopPropagation()}>
      <div className="flex w-[min(720px,96vw)] flex-col gap-6 rounded-2xl border border-white/10 bg-zinc-950/95 p-6 text-zinc-100 shadow-2xl md:flex-row">
        <div className="flex flex-1 flex-col gap-3">
          <h2 className="mb-2 text-3xl font-black tracking-wide">PAUSED</h2>
          <Button variant="primary" className="py-3" onClick={resume}>Resume</Button>
          <Button onClick={() => setSettings(true)}>Settings</Button>
          {isHost && (
            <>
              <Button onClick={() => net.send('/room/end')}>End match · back to lobby</Button>
              <Button variant="danger" onClick={() => net.send('/room/close')}>Close room</Button>
            </>
          )}
          <Button variant="danger" onClick={() => net.leaveRoom()}>Leave room</Button>
          <p className="text-xs text-zinc-500">The match keeps running while this menu is open.</p>
          {fullscreen && <p className="text-xs text-zinc-500">Fullscreen keeps browser shortcuts (like Ctrl+W) out of the game. Hold Esc to leave it.</p>}
        </div>
        <div className="flex-1">
          <div className="mb-2 text-xs font-bold uppercase tracking-widest text-zinc-400">Controls</div>
          <dl className="flex flex-col gap-1 text-sm">
            {controls.map(([a, k]) => (
              <div key={a} className="flex justify-between gap-4 border-b border-white/5 py-1">
                <dt className="text-zinc-400">{a}</dt>
                <dd className="font-mono text-xs text-zinc-200">{k}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {settings && <SettingsPanel onClose={() => setSettings(false)} />}
    </div>
  );
}
