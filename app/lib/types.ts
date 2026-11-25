// Shapes of the data exchanged with the game server (see backend dto/Views.java).

export type Team = 'RED' | 'BLUE' | 'NONE';
export type ModeId = 'SD' | 'TDM' | 'CTF' | 'DM';
export type Phase = 'LOBBY' | 'BUY' | 'LIVE' | 'ROUND_END' | 'MATCH_END';
export type Anim = 'IDLE' | 'WALK' | 'RUN' | 'JUMP' | 'CROUCH' | 'CROUCH_WALK' | 'DEAD';

export interface Box {
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
  material: 'WALL' | 'CRATE' | string;
}

export interface SpawnPoint { x: number; z: number; yaw: number }
export interface Zone { name: string; minX: number; maxX: number; minZ: number; maxZ: number }

export interface GameMap {
  id: string;
  name: string;
  size: number;
  boxes: Box[];
  southSpawns: SpawnPoint[];
  northSpawns: SpawnPoint[];
  openSpawns: SpawnPoint[];
  bombSites: Zone[];
  redFlag: SpawnPoint;
  blueFlag: SpawnPoint;
  buyLineZ: number;
}

export type WeaponCategory = 'MELEE' | 'PISTOL' | 'SMG' | 'SHOTGUN' | 'RIFLE' | 'SNIPER';

export interface WeaponDef {
  id: string;
  label: string;
  category: WeaponCategory;
  slot: number;
  price: number;
  side: 'ANY' | 'ATTACK' | 'DEFENSE';
  damage: number;
  armorPenetration: number;
  fireIntervalMs: number;
  automatic: boolean;
  magazine: number;
  reserve: number;
  reloadMs: number;
  pellets: number;
  maxRange: number;
  rangeModifier: number;
  killReward: number;
  speedMultiplier: number;
  spread: number;
  moveSpread: number;
  recoil: number;
  scope: boolean;
}

export interface EquipmentDef { id: string; label: string; price: number; side: 'ANY' | 'ATTACK' | 'DEFENSE' }

export interface ModeDef {
  id: ModeId;
  label: string;
  teamBased: boolean;
  respawns: boolean;
  defaultScoreLimit: number;
  defaultTimeLimitMinutes: number;
}

export interface GameConfig {
  map: GameMap;
  weapons: WeaponDef[];
  equipment: EquipmentDef[];
  modes: ModeDef[];
  rules: {
    tickMs: number; plantMs: number; defuseMs: number; kitDefuseMs: number; bombMs: number;
    defuseRange: number; respawnMs: number; flagReturnMs: number; playerRadius: number;
    standHeight: number; crouchHeight: number; stepHeight: number;
  };
}

export interface SlotView { slot: number; weapon: string; magazine: number; reserve: number }

export interface PlayerView {
  id: string;
  name: string;
  bot: boolean;
  team: Team;
  x: number; y: number; z: number;
  yaw: number; pitch: number;
  crouching: boolean;
  anim: Anim;
  alive: boolean;
  health: number;
  armor: number;
  helmet: boolean;
  defuseKit: boolean;
  money: number;
  kills: number; deaths: number; assists: number; score: number; headshots: number;
  ping: number;
  activeSlot: number;
  weapon: string | null;
  slots: SlotView[];
  reloadLeft: number;
  hasBomb: boolean;
  carryingFlag: Team | null;
  teleportSeq: number;
  spawnProtected: boolean;
  respawnIn: number;
}

export interface BombView {
  status: 'NONE' | 'CARRIED' | 'DROPPED' | 'PLANTED' | 'DEFUSED' | 'EXPLODED';
  x: number; y: number; z: number;
  carrierId: string | null;
  site: string | null;
  timeLeft: number;
  plantProgress: number;
  planterId: string | null;
  defuseProgress: number;
  defuserId: string | null;
}

export interface FlagView {
  team: Team;
  status: 'HOME' | 'CARRIED' | 'DROPPED';
  x: number; y: number; z: number;
  carrierId: string | null;
  returnIn: number;
}

export interface RoomSettings {
  mode: ModeId;
  scoreLimit: number;
  timeLimitMinutes: number;
  friendlyFire: boolean;
  manualTeams: boolean;
  maxPlayers: number;
  botDifficulty: 'EASY' | 'NORMAL' | 'HARD';
}

export interface RoomState {
  code: string;
  name: string;
  hostId: string;
  isPrivate: boolean;
  phase: Phase;
  mode: ModeId;
  settings: RoomSettings;
  phaseTimeLeft: number;
  matchTimeLeft: number;
  round: number;
  attackingTeam: Team;
  teamScores: Record<'RED' | 'BLUE', number>;
  bomb: BombView;
  flags: FlagView[];
  players: PlayerView[];
  votes: Record<ModeId, number>;
  winnerTeam: Team | null;
  winnerPlayerId: string | null;
  roundWinner: Team | null;
  roundReason: string | null;
  serverTime: number;
}

export interface RoomSummary {
  code: string;
  name: string;
  isPrivate: boolean;
  players: number;
  maxPlayers: number;
  mode: ModeId;
  phase: Phase;
  hostName: string;
}

export interface GameEvent<T = Record<string, unknown>> {
  type: string;
  data: T;
  t: number;
}

export interface ShotData {
  shooterId: string;
  weapon: string;
  origin: [number, number, number];
  /** [x, y, z, kind] where kind 0 = miss, 1 = player, 2 = wall */
  ends: [number, number, number, number][];
  hits: { targetId: string; damage: number; headshot: boolean; killed: boolean }[];
}

export interface KillData {
  killerId?: string;
  killerName?: string;
  killerTeam?: Team;
  victimId: string;
  victimName: string;
  victimTeam: Team;
  weapon: string;
  headshot: boolean;
  assisterName?: string;
}
