'use client';

import { useEffect, useState } from 'react';
import { updateSettings, useGame } from '../../lib/store';
import { DEFAULT_SETTINGS, keyLabel, type Keybinds } from '../../lib/settings';
import { Button, Label, Panel } from '../ui';

const BIND_LABELS: Record<keyof Keybinds, string> = {
  forward: 'Move forward',
  backward: 'Move back',
  left: 'Strafe left',
  right: 'Strafe right',
  jump: 'Jump',
  crouch: 'Crouch',
  sprint: 'Sprint',
  reload: 'Reload',
  interact: 'Plant / defuse',
  drop: 'Drop bomb',
  buy: 'Buy menu',
  scoreboard: 'Scoreboard',
  chat: 'Chat (all)',
  teamChat: 'Chat (team)',
};

function Slider({ label, value, min, max, step, format, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  format: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between">
        <Label>{label}</Label>
        <span className="font-mono text-xs text-zinc-300">{format(value)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(parseFloat(e.target.value))} className="w-full accent-amber-400" />
    </div>
  );
}

export default function SettingsPanel({ onClose }: { onClose: () => void }) {
  const settings = useGame(s => s.settings);
  const [binding, setBinding] = useState<keyof Keybinds | null>(null);

  useEffect(() => {
    if (!binding) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') {
        updateSettings({ keybinds: { ...useGame.getState().settings.keybinds, [binding]: e.code } });
      }
      setBinding(null);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [binding]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onMouseDown={e => e.stopPropagation()}>
      <Panel className="max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-xl font-bold">Settings</h2>
          <Button onClick={onClose}>Close</Button>
        </div>
        <div className="grid gap-8 md:grid-cols-2">
          <div className="flex flex-col gap-4">
            <div>
              <Label>Graphics quality</Label>
              <div className="grid grid-cols-4 gap-1">
                {(['low', 'medium', 'high', 'ultra'] as const).map(q => (
                  <button
                    key={q}
                    onClick={() => updateSettings({ quality: q })}
                    className={`rounded-md border px-2 py-1.5 text-xs font-semibold uppercase tracking-wider ${
                      settings.quality === q ? 'border-amber-400 bg-amber-400/15 text-amber-200' : 'border-white/10 bg-black/40 text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">Shadows, ambient occlusion, bloom, anti-aliasing and resolution.</p>
            </div>
            <Slider label="Mouse sensitivity" value={settings.sensitivity} min={0.1} max={4} step={0.05} format={v => v.toFixed(2)} onChange={v => updateSettings({ sensitivity: v })} />
            <Slider label="Field of view" value={settings.fov} min={60} max={110} step={1} format={v => `${v}°`} onChange={v => updateSettings({ fov: v })} />
            <Slider label="Volume" value={settings.volume} min={0} max={1} step={0.05} format={v => `${Math.round(v * 100)}%`} onChange={v => updateSettings({ volume: v })} />
            <label className="flex items-center justify-between text-sm">
              <span>Invert mouse Y</span>
              <input type="checkbox" checked={settings.invertY} onChange={e => updateSettings({ invertY: e.target.checked })} className="accent-amber-400" />
            </label>
            <label className="flex items-center justify-between text-sm">
              <span>Show FPS</span>
              <input type="checkbox" checked={settings.showFps} onChange={e => updateSettings({ showFps: e.target.checked })} className="accent-amber-400" />
            </label>
            <label className="flex items-center justify-between gap-4 text-sm">
              <span>
                Fullscreen while playing
                <span className="block text-xs text-zinc-500">Blocks browser shortcuts such as Ctrl+W (Chrome, Edge). Hold Esc to leave fullscreen.</span>
              </span>
              <input type="checkbox" checked={settings.fullscreen} onChange={e => updateSettings({ fullscreen: e.target.checked })} className="accent-amber-400" />
            </label>
            <div>
              <Label>Crosshair color</Label>
              <div className="flex gap-2">
                {['#4ade80', '#ffffff', '#facc15', '#22d3ee', '#f472b6', '#ef4444'].map(c => (
                  <button
                    key={c}
                    onClick={() => updateSettings({ crosshairColor: c })}
                    className={`h-7 w-7 rounded-full border-2 ${settings.crosshairColor === c ? 'border-white' : 'border-transparent'}`}
                    style={{ background: c }}
                    aria-label={`Crosshair ${c}`}
                  />
                ))}
              </div>
            </div>
          </div>
          <div>
            <Label>Key bindings</Label>
            <div className="flex flex-col gap-1">
              {(Object.keys(BIND_LABELS) as (keyof Keybinds)[]).map(action => (
                <div key={action} className="flex items-center justify-between text-sm">
                  <span className="text-zinc-300">{BIND_LABELS[action]}</span>
                  <button
                    onClick={() => setBinding(action)}
                    className={`min-w-24 rounded border px-2 py-1 font-mono text-xs ${
                      binding === action ? 'border-amber-400 bg-amber-400/20 text-amber-200' : 'border-white/10 bg-black/40 hover:bg-white/10'
                    }`}
                  >
                    {binding === action ? 'Press a key…' : keyLabel(settings.keybinds[action])}
                  </button>
                </div>
              ))}
            </div>
            <Button className="mt-4 w-full" onClick={() => updateSettings({ keybinds: DEFAULT_SETTINGS.keybinds })}>
              Reset key bindings
            </Button>
            <p className="mt-3 text-xs text-zinc-500">
              Fixed: mouse to aim/shoot, right click to scope, 1/2/3 or wheel to switch, Q last weapon, F5 camera, M map, Esc menu.
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
