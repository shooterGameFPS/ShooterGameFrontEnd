'use client';

import { useEffect } from 'react';
import { initSettings, useGame } from '../lib/store';
import { setVolume } from '../lib/audio';
import ConnectScreen from './menu/ConnectScreen';
import RoomBrowser from './menu/RoomBrowser';
import RoomLobby from './menu/RoomLobby';
import GameView from './game/GameView';
import Toasts from './Toasts';
import MenuScene from './menu/MenuScene';
import { net } from '../lib/net';

export default function App() {
  const connection = useGame(s => s.connection);
  const phase = useGame(s => s.room?.phase ?? null);
  const volume = useGame(s => s.settings.volume);

  useEffect(() => {
    initSettings();
    // Load the map early so the menus can show the village behind them.
    net.loadConfig().catch(() => undefined);
  }, []);

  useEffect(() => {
    setVolume(volume);
  }, [volume]);

  let screen;
  if (connection !== 'online') screen = <ConnectScreen />;
  else if (phase === null) screen = <RoomBrowser />;
  else if (phase === 'LOBBY') screen = <RoomLobby />;
  else screen = <GameView />;

  const inGame = connection === 'online' && phase !== null && phase !== 'LOBBY';
  return (
    <>
      {!inGame && (
        <div className="fixed inset-0 bg-zinc-950">
          <MenuScene />
        </div>
      )}
      {screen}
      <Toasts />
    </>
  );
}
