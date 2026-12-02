'use client';

import { useEffect, useRef, useState } from 'react';
import { net } from '../../lib/net';
import { setUi, useGame } from '../../lib/store';
import { TEAM_TEXT } from './usePoll';
import { requestLock } from '../game/GameView';

/** Lobby chat (always open) or in-game chat (opened with Y / U). */
export default function ChatBox({ lobby = false }: { lobby?: boolean }) {
  const chat = useGame(s => s.chat);
  const mode = useGame(s => s.ui.chat);
  const [text, setText] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const open = lobby || mode !== null;

  useEffect(() => {
    if (!lobby && mode) input.current?.focus();
  }, [lobby, mode]);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [chat.length, open]);

  useEffect(() => {
    if (lobby) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [lobby]);

  const close = () => {
    setText('');
    if (!lobby) {
      setUi({ chat: null });
      requestLock();
    }
  };
  const send = () => {
    const t = text.trim();
    if (t) net.send('/room/chat', { text: t, teamOnly: mode === 'team' });
    if (lobby) setText('');
    else close();
  };

  const visible = open ? chat : chat.filter(c => now - c.at < 8000);

  return (
    <div className={lobby ? 'flex h-64 flex-col' : 'pointer-events-auto absolute bottom-36 left-4 flex w-96 flex-col'}>
      <div ref={list} className={`flex flex-1 flex-col gap-0.5 overflow-y-auto text-sm ${open && !lobby ? 'max-h-52 rounded-t-lg bg-black/60 p-2' : ''} ${lobby ? '' : 'max-h-52'}`}>
        {visible.slice(-30).map(c =>
          c.system ? (
            <div key={c.id} className="text-xs italic text-zinc-500">{c.text}</div>
          ) : (
            <div key={c.id} className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              {c.teamOnly && <span className="mr-1 text-[10px] font-bold text-zinc-400">[TEAM]</span>}
              <span className={`font-bold ${TEAM_TEXT[c.team]}`}>{c.name}:</span> <span className="text-zinc-100">{c.text}</span>
            </div>
          ),
        )}
      </div>
      {open && (
        <form
          onSubmit={e => {
            e.preventDefault();
            send();
          }}
          className="mt-1 flex items-center gap-2"
        >
          {!lobby && <span className="text-xs font-bold uppercase text-amber-300">{mode === 'team' ? 'Team' : 'All'}</span>}
          <input
            ref={input}
            value={text}
            maxLength={140}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape' && !lobby) {
                e.preventDefault();
                close();
              }
              e.stopPropagation();
            }}
            placeholder={lobby ? 'Say something…' : 'Enter to send, Esc to cancel'}
            className="flex-1 rounded-md border border-white/10 bg-black/60 px-2 py-1.5 text-sm text-white outline-none focus:border-amber-400/60"
          />
        </form>
      )}
    </div>
  );
}
