'use client';

import { useGame } from '../lib/store';

export default function Toasts() {
  const toasts = useGame(s => s.toasts);
  return (
    <div className="pointer-events-none fixed left-1/2 top-24 z-[100] flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`rounded-lg px-4 py-2 text-sm font-semibold shadow-lg backdrop-blur ${
            t.kind === 'error' ? 'bg-red-600/90 text-white' : 'bg-zinc-900/90 text-zinc-100 border border-white/10'
          }`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
