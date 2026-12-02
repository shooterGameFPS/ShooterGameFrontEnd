export interface Keybinds {
  forward: string;
  backward: string;
  left: string;
  right: string;
  jump: string;
  crouch: string;
  sprint: string;
  reload: string;
  interact: string;
  drop: string;
  buy: string;
  scoreboard: string;
  chat: string;
  teamChat: string;
}

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface UserSettings {
  quality: GraphicsQuality;
  sensitivity: number;
  fov: number;
  volume: number;
  invertY: boolean;
  crosshairColor: string;
  showFps: boolean;
  /** Play in fullscreen with the keyboard locked, so browser shortcuts like Ctrl+W can't interrupt. */
  fullscreen: boolean;
  keybinds: Keybinds;
}

export const DEFAULT_KEYBINDS: Keybinds = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  crouch: 'ControlLeft',
  sprint: 'ShiftLeft',
  reload: 'KeyR',
  interact: 'KeyE',
  drop: 'KeyG',
  buy: 'KeyB',
  scoreboard: 'Tab',
  chat: 'KeyY',
  teamChat: 'KeyU',
};

export const DEFAULT_SETTINGS: UserSettings = {
  quality: 'high',
  sensitivity: 1,
  fov: 78,
  volume: 0.6,
  invertY: false,
  crosshairColor: '#4ade80',
  showFps: false,
  fullscreen: true,
  keybinds: DEFAULT_KEYBINDS,
};

const KEY = 'outpost.settings.v1';

/** Per-quality rendering budget. */
export const QUALITY = {
  low: { dpr: 0.75, shadows: 0, ao: false, aoHalf: true, aoSamples: 8, bloom: false, msaa: 0, anisotropy: 2, foliage: false, lamps: false },
  medium: { dpr: 1, shadows: 1024, ao: true, aoHalf: true, aoSamples: 8, bloom: true, msaa: 0, anisotropy: 4, foliage: true, lamps: false },
  high: { dpr: 1.5, shadows: 2048, ao: true, aoHalf: false, aoSamples: 16, bloom: true, msaa: 4, anisotropy: 8, foliage: true, lamps: true },
  ultra: { dpr: 2, shadows: 4096, ao: true, aoHalf: false, aoSamples: 32, bloom: true, msaa: 8, anisotropy: 16, foliage: true, lamps: true },
} as const;

export function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed, keybinds: { ...DEFAULT_KEYBINDS, ...(parsed.keybinds ?? {}) } };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable (private mode); settings stay in memory.
  }
}

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const names: Record<string, string> = {
    Space: 'Space', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift',
    AltLeft: 'L-Alt', Tab: 'Tab', CapsLock: 'Caps', Enter: 'Enter', Backquote: '`',
  };
  return names[code] ?? code;
}
