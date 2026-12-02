'use client';

import { useEffect } from 'react';
import { local } from '../../lib/local';
import { setUi, useGame } from '../../lib/store';
import type { GameMap } from '../../lib/types';
import BuyMenu, { closeBuyMenu } from './BuyMenu';
import CenterInfo from './CenterInfo';
import ChatBox from './ChatBox';
import Crosshair from './Crosshair';
import DamageIndicator from './DamageIndicator';
import KillFeed from './KillFeed';
import MatchEnd from './MatchEnd';
import Minimap from './Minimap';
import PauseMenu from './PauseMenu';
import Scoreboard from './Scoreboard';
import StatusBar from './StatusBar';
import TopBar from './TopBar';
import { usePoll } from './usePoll';
import { DEV_TOOLS } from '../../lib/env';

function canOpenBuy() {
  const { room, me } = useGame.getState();
  if (!room || !me?.alive) return false;
  if (room.mode === 'SD') return room.phase === 'BUY';
  return room.phase === 'LIVE';
}

function Debug() {
  const show = useGame(s => s.ui.debug || s.settings.showFps);
  const text = usePoll(() => {
    const { ui, ping } = useGame.getState();
    const p = local.position;
    return `${Math.round(local.fps)} fps · ${ping} ms${ui.debug ? ` · x ${p.x.toFixed(1)} y ${p.y.toFixed(2)} z ${p.z.toFixed(1)} · yaw ${local.yaw.toFixed(2)}` : ''}`;
  }, 4);
  if (!show) return null;
  return <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 font-mono text-[11px] text-emerald-300/80">{text}</div>;
}

export default function Hud({ map }: { map: GameMap }) {
  const room = useGame(s => s.room);

  useEffect(() => {
    const canvasLocked = () => !!document.pointerLockElement;
    const onLockChange = () => {
      const { ui } = useGame.getState();
      if (canvasLocked()) {
        if (ui.paused || ui.entering) setUi({ paused: false, entering: false });
      } else if (!ui.entering && !ui.buyOpen && !ui.chat) {
        setUi({ paused: true });
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const { ui, settings } = useGame.getState();
      if (ui.chat || e.target instanceof HTMLInputElement) return;
      const kb = settings.keybinds;
      if (e.code === kb.scoreboard) {
        e.preventDefault();
        setUi({ scoreboard: true });
      } else if (e.code === 'KeyM') {
        setUi({ bigMap: true });
      } else if (e.code === kb.buy && !e.repeat) {
        if (ui.buyOpen) closeBuyMenu();
        else if (canOpenBuy() && !ui.paused) {
          setUi({ buyOpen: true });
          document.exitPointerLock();
        }
      } else if ((e.code === kb.chat || e.code === kb.teamChat) && !e.repeat && !ui.paused) {
        e.preventDefault();
        setUi({ chat: e.code === kb.teamChat ? 'team' : 'all', buyOpen: false });
        document.exitPointerLock();
      } else if (e.code === 'Escape' && ui.buyOpen) {
        closeBuyMenu();
      } else if (e.code === 'Escape' && document.pointerLockElement) {
        // With the keyboard locked in fullscreen, Esc reaches the page instead of freeing the mouse.
        document.exitPointerLock();
      } else if (e.code === 'F5') {
        // Never reloads the page mid-match; cycles the testing cameras in development builds only.
        e.preventDefault();
        if (!DEV_TOOLS) return;
        const order = ['first', 'third', 'front'] as const;
        setUi({ cameraMode: order[(order.indexOf(ui.cameraMode) + 1) % order.length] });
      } else if (e.code === 'F3') {
        e.preventDefault();
        setUi({ debug: !ui.debug });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const kb = useGame.getState().settings.keybinds;
      if (e.code === kb.scoreboard) setUi({ scoreboard: false });
      if (e.code === 'KeyM') setUi({ bigMap: false });
    };
    document.addEventListener('pointerlockchange', onLockChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    // Joining: the loading screen ends with "click to play" (the click captures the mouse and
    // unlocks audio, which browsers only allow on a user gesture), not with the pause menu.
    setUi({ paused: false, entering: !document.pointerLockElement });
    return () => {
      document.removeEventListener('pointerlockchange', onLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (document.pointerLockElement) document.exitPointerLock();
    };
  }, []);

  // Buy time ended while the menu was open.
  useEffect(() => {
    const ui = useGame.getState().ui;
    if (ui.buyOpen && !canOpenBuy()) setUi({ buyOpen: false });
  }, [room?.phase, room?.mode]);

  // Facing the character there is nothing to aim at.
  const cameraMode = useGame(s => s.ui.cameraMode);
  return (
    <div className="pointer-events-none absolute inset-0 text-white">
      <Minimap map={map} />
      <TopBar />
      <KillFeed />
      <DamageIndicator />
      {cameraMode !== 'front' && <Crosshair />}
      <CenterInfo />
      <StatusBar />
      <ChatBox />
      <Debug />
      <div className="pointer-events-auto">
        <BuyMenu />
        <PauseMenu />
      </div>
      <Scoreboard />
      <MatchEnd />
    </div>
  );
}
