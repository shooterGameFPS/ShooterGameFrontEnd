'use client';

import { useState } from 'react';
import { net } from '../../lib/net';
import { useGame } from '../../lib/store';
import type { ModeId, PlayerView, Team } from '../../lib/types';
import { Backdrop, Button, Label, MODE_INFO, Panel, TeamDot } from '../ui';
import SettingsPanel from './SettingsPanel';
import ChatBox from '../hud/ChatBox';

const MODES: ModeId[] = ['SD', 'TDM', 'CTF', 'DM'];

function PlayerRow({ p, isHost, isMe, canKick }: { p: PlayerView; isHost: boolean; isMe: boolean; canKick: boolean }) {
  return (
    <li className="flex items-center gap-2 rounded-lg bg-black/30 px-3 py-2 text-sm">
      <TeamDot team={p.team} />
      <span className={`truncate ${isMe ? 'font-bold text-amber-300' : ''}`}>{p.name}</span>
      {p.bot && <span className="rounded bg-zinc-700 px-1.5 text-[10px] font-bold text-zinc-300">BOT</span>}
      {isHost && <span className="rounded bg-amber-500/20 px-1.5 text-[10px] font-bold text-amber-300">HOST</span>}
      <span className="ml-auto font-mono text-xs text-zinc-500">{p.bot ? '' : `${p.ping}ms`}</span>
      {canKick && !isMe && (
        <button onClick={() => net.send('/room/kick', { playerId: p.id })} className="text-xs text-zinc-500 hover:text-red-400" title="Remove">
          ✕
        </button>
      )}
    </li>
  );
}

function NumberField({ label, value, min, max, onChange, disabled }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void; disabled: boolean;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <Button disabled={disabled || value <= min} onClick={() => onChange(value - 1)} className="px-3">−</Button>
        <span className="w-10 text-center font-mono text-lg">{value}</span>
        <Button disabled={disabled || value >= max} onClick={() => onChange(value + 1)} className="px-3">+</Button>
      </div>
    </div>
  );
}

export default function RoomLobby() {
  const room = useGame(s => s.room)!;
  const me = useGame(s => s.me);
  const playerId = useGame(s => s.playerId);
  const config = useGame(s => s.config);
  const [showSettings, setShowSettings] = useState(false);
  const isHost = room.hostId === playerId;
  const s = room.settings;
  const mode = config?.modes.find(m => m.id === s.mode);
  const teamBased = mode?.teamBased ?? true;

  const setSettings = (patch: Record<string, unknown>) => net.send('/room/settings', patch);
  const team = (t: Team) => room.players.filter(p => p.team === t);
  const unassigned = room.players.filter(p => p.team === 'NONE');
  const scoreLabel = s.mode === 'SD' ? 'Rounds to win' : s.mode === 'CTF' ? 'Captures to win' : 'Kill limit';

  const teamColumn = (t: Team) => (
    <div className="flex-1">
      <div className="mb-2 flex items-center justify-between">
        <span className={`text-sm font-black tracking-widest ${t === 'RED' ? 'text-red-400' : 'text-sky-400'}`}>
          {t === 'RED' ? 'RED' : 'BLUE'} · {team(t).length}
        </span>
        <div className="flex gap-1">
          {s.manualTeams && me?.team !== t && (
            <Button variant={t === 'RED' ? 'red' : 'blue'} className="px-2 py-1 text-xs" onClick={() => net.send('/room/team', { team: t })}>
              Join
            </Button>
          )}
          {isHost && (
            <Button className="px-2 py-1 text-xs" onClick={() => net.send('/room/bot', { team: t })}>
              + Bot
            </Button>
          )}
        </div>
      </div>
      <ul className="flex flex-col gap-1.5">
        {team(t).map(p => (
          <PlayerRow key={p.id} p={p} isHost={p.id === room.hostId} isMe={p.id === playerId} canKick={isHost} />
        ))}
      </ul>
    </div>
  );

  return (
    <Backdrop>
      <div className="mx-auto flex max-w-6xl flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.3em] text-zinc-500">Room lobby</div>
            <h1 className="text-3xl font-black">{room.name}</h1>
            <button
              className="mt-1 font-mono text-sm text-amber-300 hover:text-amber-200"
              onClick={() => void navigator.clipboard?.writeText(room.code)}
              title="Copy code"
            >
              Code {room.code} {room.isPrivate && '· 🔒'}
            </button>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => setShowSettings(true)}>Settings</Button>
            {isHost && (
              <Button variant="danger" onClick={() => net.send('/room/close')}>
                Close room
              </Button>
            )}
            <Button onClick={() => net.leaveRoom()}>Leave</Button>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <div className="flex flex-col gap-6">
            <Panel className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-bold">Game mode</h2>
                <span className="text-xs text-zinc-500">{isHost ? 'Pick the mode — players can vote' : 'Vote for the mode you want'}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {MODES.map(m => {
                  const active = s.mode === m;
                  return (
                    <button
                      key={m}
                      onClick={() => (isHost ? setSettings({ mode: m }) : net.send('/room/vote', { mode: m }))}
                      className={`relative rounded-xl border p-3 text-left transition-colors ${
                        active ? 'border-amber-400 bg-amber-400/15' : 'border-white/10 bg-black/30 hover:bg-white/5'
                      }`}
                    >
                      <div className="text-lg font-black">{MODE_INFO[m].short}</div>
                      <div className="text-[11px] leading-tight text-zinc-400">{config?.modes.find(x => x.id === m)?.label}</div>
                      {room.votes[m] > 0 && (
                        <span className="absolute right-2 top-2 rounded-full bg-sky-500 px-1.5 text-[10px] font-bold">{room.votes[m]}</span>
                      )}
                      {m === 'SD' && <span className="mt-1 block text-[10px] font-bold uppercase text-amber-400">Main mode</span>}
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-sm text-zinc-400">{MODE_INFO[s.mode].blurb}</p>
            </Panel>

            <Panel className="p-5">
              <h2 className="mb-4 font-bold">Match settings</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <NumberField label={scoreLabel} value={s.scoreLimit} min={1} max={s.mode === 'SD' ? 16 : 200} disabled={!isHost}
                  onChange={v => setSettings({ scoreLimit: v })} />
                {s.mode !== 'SD' && (
                  <NumberField label="Minutes" value={s.timeLimitMinutes} min={1} max={60} disabled={!isHost}
                    onChange={v => setSettings({ timeLimitMinutes: v })} />
                )}
                <NumberField label="Max players" value={s.maxPlayers} min={2} max={16} disabled={!isHost}
                  onChange={v => setSettings({ maxPlayers: v })} />
                <div>
                  <Label>Bot skill</Label>
                  <select
                    disabled={!isHost}
                    value={s.botDifficulty}
                    onChange={e => setSettings({ botDifficulty: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm"
                  >
                    <option value="EASY">Easy</option>
                    <option value="NORMAL">Normal</option>
                    <option value="HARD">Hard</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" disabled={!isHost} checked={s.friendlyFire} onChange={e => setSettings({ friendlyFire: e.target.checked })} className="accent-amber-400" />
                  Friendly fire
                </label>
                {teamBased && (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" disabled={!isHost} checked={s.manualTeams} onChange={e => setSettings({ manualTeams: e.target.checked })} className="accent-amber-400" />
                    Players pick teams
                  </label>
                )}
              </div>
              {!s.manualTeams && teamBased && <p className="mt-3 text-xs text-zinc-500">Teams are shuffled when the match starts.</p>}
            </Panel>
          </div>

          <div className="flex flex-col gap-6">
            <Panel className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-bold">
                  Players {room.players.length}/{s.maxPlayers}
                </h2>
                {isHost && !teamBased && (
                  <Button className="px-2 py-1 text-xs" onClick={() => net.send('/room/bot', {})}>
                    + Bot
                  </Button>
                )}
              </div>
              {teamBased ? (
                <>
                  <div className="flex gap-4">
                    {teamColumn('RED')}
                    {teamColumn('BLUE')}
                  </div>
                  {unassigned.length > 0 && (
                    <div className="mt-4">
                      <Label>Choosing a team</Label>
                      <ul className="flex flex-col gap-1.5">
                        {unassigned.map(p => (
                          <PlayerRow key={p.id} p={p} isHost={p.id === room.hostId} isMe={p.id === playerId} canKick={isHost} />
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {room.players.map(p => (
                    <PlayerRow key={p.id} p={p} isHost={p.id === room.hostId} isMe={p.id === playerId} canKick={isHost} />
                  ))}
                </ul>
              )}
              <div className="mt-5">
                {isHost ? (
                  <Button variant="primary" className="w-full py-3 text-base" onClick={() => net.send('/room/start')}>
                    Start match
                  </Button>
                ) : (
                  <div className="rounded-lg bg-black/30 py-3 text-center text-sm text-zinc-400">Waiting for the host to start…</div>
                )}
              </div>
            </Panel>
            <Panel className="p-4">
              <ChatBox lobby />
            </Panel>
          </div>
        </div>
      </div>
      {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} />}
    </Backdrop>
  );
}
