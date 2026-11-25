'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';

/** Small shared UI primitives for the menus. */

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-white/10 bg-zinc-900/80 shadow-2xl backdrop-blur-md ${className}`}>
      {children}
    </div>
  );
}

type Variant = 'primary' | 'ghost' | 'danger' | 'red' | 'blue';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-amber-400 text-zinc-950 hover:bg-amber-300 disabled:bg-zinc-700 disabled:text-zinc-400',
  ghost: 'bg-white/5 text-zinc-100 hover:bg-white/10 border border-white/10 disabled:opacity-40',
  danger: 'bg-red-600/90 text-white hover:bg-red-500 disabled:opacity-40',
  red: 'bg-red-500/20 text-red-200 border border-red-400/40 hover:bg-red-500/35 disabled:opacity-40',
  blue: 'bg-sky-500/20 text-sky-200 border border-sky-400/40 hover:bg-sky-500/35 disabled:opacity-40',
};

export function Button({ variant = 'ghost', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`rounded-lg px-4 py-2 text-sm font-semibold tracking-wide transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">{children}</div>;
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-amber-400/70 ${props.className ?? ''}`}
    />
  );
}

export function TeamDot({ team }: { team: string }) {
  const color = team === 'RED' ? 'bg-red-500' : team === 'BLUE' ? 'bg-sky-500' : 'bg-zinc-500';
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${color}`} />;
}

export function Backdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-auto bg-zinc-950 px-4 py-10 text-zinc-100">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.12),transparent_60%)]" />
      <div className="relative w-full">{children}</div>
    </div>
  );
}

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={`select-none font-black tracking-tight ${small ? 'text-2xl' : 'text-5xl sm:text-6xl'}`}>
      <span className="text-amber-400">OUT</span>POST
      {!small && <div className="mt-1 text-xs font-semibold tracking-[0.4em] text-zinc-400">TACTICAL ARENA SHOOTER</div>}
    </div>
  );
}

export const MODE_INFO: Record<string, { short: string; blurb: string }> = {
  SD: { short: 'S&D', blurb: 'Rounds, economy, no respawns. Plant or defuse the bomb.' },
  TDM: { short: 'TDM', blurb: 'Two teams, instant respawns. First to the kill limit.' },
  CTF: { short: 'CTF', blurb: 'Steal the enemy flag and bring it home.' },
  DM: { short: 'DM', blurb: 'Free-for-all. Every player for themselves.' },
};
