import { create } from 'zustand';

interface Player {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  health: number;
  team: string;
  hasFlag: boolean;
  hasBomb: boolean;
  holdingBomb: boolean;
  kills: number;
  deaths: number;
  assists: number;
  ping: number;
  animationState: 'IDLE' | 'WALK' | 'RUN' | 'JUMP' | 'CROUCH' | 'CROUCH_WALK';
}

interface Settings {
  sensitivityX: number;
  sensitivityY: number;
  keybinds: {
    forward: string;
    backward: string;
    left: string;
    right: string;
  };
}

interface Room {
  code: string;
  players: Record<string, Player>;
  gameMode: string;
  votes: Record<string, number>;
  gameStarted: boolean;
  teamScores: Record<string, number>;
  redFlagCarrierId: string | null;
  blueFlagCarrierId: string | null;
  bombStatus: string;
  bombCarrierId: string | null;
  bombX: number;
  bombY: number;
  bombZ: number;
  hostId: string;
  name: string;
  private: boolean;
  password?: string;
  manualTeamSelection: boolean;
  balancedTeams: boolean;
  winner?: string;
  roundEndTime?: number;
  attackTeam: string;
  isBuyPhase?: boolean;
  buyPhaseEndTime?: number;
}

interface GameState {
  player: Player | null;
  room: Room | null;
  socket: any | null;
  stompClient: any | null;
  settings: Settings;
  interaction: { type: 'PLANT' | 'DEFUSE', progress: number } | null;
  roomSubscription: any | null;
  connected: boolean;
  setPlayer: (player: Player | null) => void;
  setRoom: (room: Room | null) => void;
  setSocket: (socket: any, stompClient: any) => void;
  setConnected: (connected: boolean) => void;
  setSettings: (settings: Settings) => void;
  setRoomSubscription: (sub: any | null) => void;
  setInteraction: (interaction: { type: 'PLANT' | 'DEFUSE', progress: number } | null) => void;
}

export const useGameStore = create<GameState>((set) => ({
  player: null,
  room: null,
  socket: null,
  stompClient: null,
  roomSubscription: null,
  connected: false,
  settings: {
    sensitivityX: 1,
    sensitivityY: 1,
    keybinds: {
      forward: 'KeyW',
      backward: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
    },
  },
  interaction: null,
  setPlayer: (player) => set({ player }),
  setRoom: (room) => set({ room }),
  setSocket: (socket, stompClient) => set({ socket, stompClient }),
  setConnected: (connected) => set({ connected }),
  setSettings: (settings) => set({ settings }),
  setRoomSubscription: (roomSubscription) => set({ roomSubscription }),
  setInteraction: (interaction) => set({ interaction }),
}));
