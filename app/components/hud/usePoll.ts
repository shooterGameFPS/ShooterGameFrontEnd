'use client';

import { useEffect, useState } from 'react';

/** Re-reads a value from mutable (non-React) state at a fixed rate. */
export function usePoll<T>(read: () => T, hz = 15): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const id = setInterval(() => {
      const next = read();
      setValue(prev => (Object.is(prev, next) ? prev : next));
    }, 1000 / hz);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `read` is an inline accessor
  }, [hz]);
  return value;
}

export function formatTime(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const TEAM_TEXT: Record<string, string> = {
  RED: 'text-red-400',
  BLUE: 'text-sky-400',
  NONE: 'text-zinc-200',
};
