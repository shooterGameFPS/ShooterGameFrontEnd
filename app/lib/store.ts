import { create } from 'zustand';
import type { GameConfig, KillData, PlayerView, RoomState, Team } from './types';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type UserSettings } from './settings';

export interface FeedEntry { id: number; kill: KillData; at: number }
export interface ChatEntry { id: number; name: string; team: Team; text: string; teamOnly: boolean; system: boolean; at: number }
export interface Announcement { id: number; title: string; subtitle?: string; color: string; at: number; duration: number }
export interface Toast { id: number; text: string; kind: 'error' | 'info'; at: number }
export interface DamageIndicator { id: number; x: number; z: number; at: number }

export interface UiState {
  paused: boolean;
  /** Joining a match: the loading screen, then "click to play" until the mouse is captured. */
  entering: boolean;
  buyOpen: boolean;
  chat: null | 'all' | 'team';
  scoreboard: boolean;
  bigMap: boolean;
  /** Always first person in production; F5 cycles third person and a facing camera in dev builds (testing). */
  cameraMode: 'first' | 'third' | 'front';
  debug: boolean;
}

export type ConnectionStatus = 'idle' | 'connecting' | 'online' | 'offline';

interface GameStore {
  connection: ConnectionStatus;
  playerId: string | null;
  playerName: string;
  config: GameConfig | null;
  room: RoomState | null;
  me: PlayerView | null;
  ping: number;

  feed: FeedEntry[];
  chat: ChatEntry[];
  announcements: Announcement[];
  toasts: Toast[];
  damage: DamageIndicator[];
  hitmarker: { at: number; kill: boolean; headshot: boolean } | null;
  /** The player who last killed us, for the death camera. */
  killer: { id: string; name: string; weapon: string; headshot: boolean } | null;

  ui: UiState;
  settings: UserSettings;
}

export const useGame = create<GameStore>(() => ({
  connection: 'idle',
  playerId: null,
  playerName: '',
  config: null,
  room: null,
  me: null,
  ping: 0,
  feed: [],
  chat: [],
  announcements: [],
  toasts: [],
  damage: [],
  hitmarker: null,
  killer: null,
  ui: { paused: false, entering: false, buyOpen: false, chat: null, scoreboard: false, bigMap: false, cameraMode: 'first', debug: false },
  settings: DEFAULT_SETTINGS,
}));

let seq = 1;
const nextId = () => seq++;

export function initSettings() {
  useGame.setState({ settings: loadSettings() });
}

export function updateSettings(patch: Partial<UserSettings>) {
  const settings = { ...useGame.getState().settings, ...patch };
  saveSettings(settings);
  useGame.setState({ settings });
}

export function setUi(patch: Partial<UiState>) {
  useGame.setState(s => ({ ui: { ...s.ui, ...patch } }));
}

/** Non-reactive id → player index of the latest snapshot, for per-frame lookups. */
export const playerIndex = new Map<string, PlayerView>();

export function setRoomState(room: RoomState | null) {
  const { playerId } = useGame.getState();
  playerIndex.clear();
  room?.players.forEach(p => playerIndex.set(p.id, p));
  const me = (playerId && playerIndex.get(playerId)) || null;
  useGame.setState({ room, me });
}

export function resetRoom() {
  playerIndex.clear();
  useGame.setState({
    room: null, me: null, feed: [], chat: [], announcements: [], damage: [], hitmarker: null, killer: null,
    ui: { paused: false, entering: false, buyOpen: false, chat: null, scoreboard: false, bigMap: false, cameraMode: 'first', debug: false },
  });
}

export function toast(text: string, kind: Toast['kind'] = 'info') {
  const entry = { id: nextId(), text, kind, at: Date.now() };
  useGame.setState(s => ({ toasts: [...s.toasts.slice(-3), entry] }));
  setTimeout(() => useGame.setState(s => ({ toasts: s.toasts.filter(t => t.id !== entry.id) })), 3500);
}

export function announce(title: string, color = '#ffffff', subtitle?: string, duration = 2600) {
  const entry = { id: nextId(), title, subtitle, color, at: Date.now(), duration };
  useGame.setState(s => ({ announcements: [...s.announcements.slice(-1), entry] }));
  setTimeout(() => useGame.setState(s => ({ announcements: s.announcements.filter(a => a.id !== entry.id) })), duration);
}

export function pushFeed(kill: KillData) {
  const entry = { id: nextId(), kill, at: Date.now() };
  useGame.setState(s => ({ feed: [...s.feed.slice(-5), entry] }));
  setTimeout(() => useGame.setState(s => ({ feed: s.feed.filter(f => f.id !== entry.id) })), 7000);
}

export function pushChat(entry: Omit<ChatEntry, 'id' | 'at'>) {
  useGame.setState(s => ({ chat: [...s.chat.slice(-30), { ...entry, id: nextId(), at: Date.now() }] }));
}

export function pushDamage(x: number, z: number) {
  const entry = { id: nextId(), x, z, at: Date.now() };
  useGame.setState(s => ({ damage: [...s.damage.slice(-4), entry] }));
  setTimeout(() => useGame.setState(s => ({ damage: s.damage.filter(d => d.id !== entry.id) })), 1200);
}

export function showHitmarker(kill: boolean, headshot: boolean) {
  useGame.setState({ hitmarker: { at: Date.now(), kill, headshot } });
}

export function weaponDef(id: string | null | undefined) {
  if (!id) return undefined;
  return useGame.getState().config?.weapons.find(w => w.id === id);
}
