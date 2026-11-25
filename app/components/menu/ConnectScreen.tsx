'use client';

import { useEffect, useRef, useState } from 'react';
import { net } from '../../lib/net';
import { useGame } from '../../lib/store';
import { unlockAudio } from '../../lib/audio';
import { serverUrl } from '../../lib/env';
import { Backdrop, Button, Label, Logo, Panel, TextInput } from '../ui';

const NAME_KEY = 'outpost.name';

export default function ConnectScreen() {
  const connection = useGame(s => s.connection);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const autoTried = useRef(false);

  const connect = async (playerName: string) => {
    const trimmed = playerName.trim().slice(0, 16);
    if (!trimmed) return;
    setError(null);
    unlockAudio();
    try {
      localStorage.setItem(NAME_KEY, trimmed);
    } catch {
      // ignore storage errors
    }
    try {
      await net.loadConfig();
      await net.connect(trimmed);
    } catch (e) {
      setError(`${(e as Error).message}. Is the server running at ${serverUrl()}?`);
    }
  };

  useEffect(() => {
    if (autoTried.current) return;
    autoTried.current = true;
    let saved = '';
    try {
      saved = localStorage.getItem(NAME_KEY) ?? '';
    } catch {
      saved = '';
    }
    if (saved) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the saved nickname once on mount
      setName(saved);
      void connect(saved);
    }
  }, []);

  const busy = connection === 'connecting';

  return (
    <Backdrop>
      <div className="mx-auto flex max-w-md flex-col items-center gap-10">
        <Logo />
        <Panel className="w-full p-6">
          <form
            onSubmit={e => {
              e.preventDefault();
              void connect(name);
            }}
            className="flex flex-col gap-4"
          >
            <div>
              <Label>Callsign</Label>
              <TextInput
                autoFocus
                maxLength={16}
                placeholder="Enter your nickname"
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </div>
            <Button type="submit" variant="primary" disabled={busy || !name.trim()} className="py-3 text-base">
              {busy ? 'Connecting…' : 'Play'}
            </Button>
            {error && <p className="text-sm text-red-400">{error}</p>}
          </form>
        </Panel>
        <p className="text-center text-xs text-zinc-500">
          Search &amp; Destroy · Team Deathmatch · Capture the Flag · Deathmatch
        </p>
      </div>
    </Backdrop>
  );
}
