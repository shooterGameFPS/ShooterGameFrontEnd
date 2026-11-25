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

export interface UserSettings {
  sensitivity: number;
  fov: number;
  volume: number;
  invertY: boolean;
  crosshairColor: string;
  showFps: boolean;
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
  sensitivity: 1,
  fov: 78,
  volume: 0.6,
  invertY: false,
  crosshairColor: '#4ade80',
  showFps: false,
  keybinds: DEFAULT_KEYBINDS,
};

const KEY = 'outpost.settings.v1';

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
