'use client';

import { useEffect, useState } from 'react';
import { net } from '../../lib/net';
import { useGame } from '../../lib/store';
import { serverUrl } from '../../lib/env';
import type { RoomSummary } from '../../lib/types';
import { Backdrop, Button, Label, Logo, MODE_INFO, Panel, TextInput } from '../ui';
import SettingsPanel from './SettingsPanel';

export default function RoomBrowser() {
  const playerName = useGame(s => s.playerName);
  const ping = useGame(s => s.ping);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomName, setRoomName] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [askPassword, setAskPassword] = useState<RoomSummary | null>(null);
  const [joinPassword, setJoinPassword] = useState('');
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`${serverUrl()}/api/rooms`)
        .then(r => r.json())
        .then((data: RoomSummary[]) => alive && setRooms(data))
        .catch(() => undefined);
    load();
    const timer = setInterval(load, 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const create = () => net.send('/room/create', { playerName, name: roomName, password: password || null });
  const join = (roomCode: string, pw?: string) =>
    net.send('/room/join', { code: roomCode.trim().toUpperCase(), playerName, password: pw ?? null });

  return (
    <Backdrop>
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Logo small />
          <div className="flex items-center gap-3 text-sm text-zinc-400">
            <span>
              Playing as <span className="font-semibold text-zinc-100">{playerName}</span>
            </span>
            <span className="rounded bg-white/5 px-2 py-0.5 font-mono text-xs">{ping} ms</span>
            <Button onClick={() => setShowSettings(true)}>Settings</Button>
            <Button onClick={() => net.disconnect()} variant="ghost">
              Sign out
            </Button>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <Panel className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Servers</h2>
              <span className="text-xs text-zinc-500">{rooms.length} online</span>
            </div>
            {rooms.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-10 text-center text-sm text-zinc-500">
                No rooms yet. Create one and add some bots to start playing right away.
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {rooms.map(r => (
                  <li key={r.code} className="flex items-center gap-4 rounded-xl border border-white/5 bg-black/30 px-4 py-3">
                    <div className="w-14 rounded bg-amber-400/15 py-1 text-center text-xs font-black text-amber-300">
                      {MODE_INFO[r.mode]?.short ?? r.mode}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">
                        {r.isPrivate && <span title="Password protected">🔒 </span>}
                        {r.name}
                      </div>
                      <div className="text-xs text-zinc-500">
                        Host {r.hostName} · {r.phase === 'LOBBY' ? 'In lobby' : 'Match in progress'} · {r.code}
                      </div>
                    </div>
                    <div className="font-mono text-sm text-zinc-300">
                      {r.players}/{r.maxPlayers}
                    </div>
                    <Button
                      variant="primary"
                      disabled={r.players >= r.maxPlayers}
                      onClick={() => {
                        if (r.isPrivate) {
                          setJoinPassword('');
                          setAskPassword(r);
                        } else join(r.code);
                      }}
                    >
                      Join
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <div className="flex flex-col gap-6">
            <Panel className="p-5">
              <h2 className="mb-4 text-lg font-bold">Create room</h2>
              <div className="flex flex-col gap-3">
                <div>
                  <Label>Room name</Label>
                  <TextInput maxLength={32} placeholder={`${playerName}'s room`} value={roomName} onChange={e => setRoomName(e.target.value)} />
                </div>
                <div>
                  <Label>Password (optional)</Label>
                  <TextInput type="password" value={password} onChange={e => setPassword(e.target.value)} />
                </div>
                <Button variant="primary" onClick={create}>
                  Create
                </Button>
              </div>
            </Panel>
            <Panel className="p-5">
              <h2 className="mb-4 text-lg font-bold">Join by code</h2>
              <form
                className="flex gap-2"
                onSubmit={e => {
                  e.preventDefault();
                  const room = rooms.find(r => r.code === code.trim().toUpperCase());
                  if (room?.isPrivate) setAskPassword(room);
                  else join(code);
                }}
              >
                <TextInput placeholder="ABCDE" maxLength={5} value={code} onChange={e => setCode(e.target.value.toUpperCase())} className="font-mono uppercase" />
                <Button type="submit" disabled={code.trim().length < 5}>
                  Join
                </Button>
              </form>
            </Panel>
          </div>
        </div>
      </div>

      {askPassword && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <Panel className="w-full max-w-sm p-6">
            <h3 className="mb-4 font-bold">Password for “{askPassword.name}”</h3>
            <form
              className="flex flex-col gap-3"
              onSubmit={e => {
                e.preventDefault();
                join(askPassword.code, joinPassword);
                setAskPassword(null);
              }}
            >
              <TextInput type="password" autoFocus value={joinPassword} onChange={e => setJoinPassword(e.target.value)} />
              <div className="flex justify-end gap-2">
                <Button type="button" onClick={() => setAskPassword(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary">
                  Join
                </Button>
              </div>
            </form>
          </Panel>
        </div>
      )}
      {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} />}
    </Backdrop>
  );
}
