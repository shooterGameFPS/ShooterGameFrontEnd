import { Client, type IMessage, type StompSubscription } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { serverUrl } from './env';
import { resetRoom, setRoomState, toast, useGame } from './store';
import type { GameConfig, GameEvent, RoomState } from './types';
import { handleDirect, handleEvent } from './events';

/** Single STOMP connection to the game server. */
class Connection {
  private client: Client | null = null;
  private roomSubs: StompSubscription[] = [];
  private roomCode: string | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private lastRtt = 0;

  async loadConfig(): Promise<GameConfig> {
    const res = await fetch(`${serverUrl()}/api/config`);
    if (!res.ok) throw new Error(`Config request failed (${res.status})`);
    const config = (await res.json()) as GameConfig;
    useGame.setState({ config });
    return config;
  }

  connect(playerName: string): Promise<void> {
    this.disconnect();
    useGame.setState({ connection: 'connecting', playerName });
    return new Promise((resolve, reject) => {
      let settled = false;
      const client = new Client({
        webSocketFactory: () => new SockJS(`${serverUrl()}/ws`),
        reconnectDelay: 0,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
      });
      client.onConnect = () => {
        client.subscribe('/app/session', (msg: IMessage) => {
          const { playerId } = JSON.parse(msg.body) as { playerId: string };
          useGame.setState({ playerId, connection: 'online' });
          client.subscribe('/user/queue/errors', m => toast((JSON.parse(m.body) as { message: string }).message, 'error'));
          client.subscribe('/user/queue/direct', m => this.onDirect(JSON.parse(m.body) as GameEvent));
          this.startPing();
          settled = true;
          resolve();
        });
      };
      const fail = (reason: string) => {
        this.stopPing();
        this.dropRoomSubs();
        resetRoom();
        useGame.setState({ connection: 'offline', playerId: null });
        if (!settled) {
          settled = true;
          reject(new Error(reason));
        } else {
          toast('Disconnected from server', 'error');
        }
      };
      client.onWebSocketClose = () => fail('Could not reach the game server');
      client.onStompError = frame => fail(frame.headers.message ?? 'Server error');
      this.client = client;
      client.activate();
    });
  }

  disconnect() {
    this.stopPing();
    this.dropRoomSubs();
    if (this.client) {
      this.client.onWebSocketClose = () => undefined;
      void this.client.deactivate();
      this.client = null;
    }
  }

  send(destination: string, body: unknown = {}) {
    if (!this.client?.connected) return;
    this.client.publish({ destination: `/app${destination}`, body: JSON.stringify(body) });
  }

  leaveRoom() {
    this.send('/room/leave');
    this.dropRoomSubs();
    resetRoom();
  }

  private onDirect(event: GameEvent) {
    if (event.type === 'JOINED') {
      this.subscribeRoom(event.data.code as string);
      return;
    }
    if (event.type === 'KICKED') {
      this.dropRoomSubs();
      resetRoom();
      toast('You were removed from the room by the host', 'error');
      return;
    }
    if (event.type === 'PONG') {
      const sent = Number(event.data.t);
      if (Number.isFinite(sent)) {
        this.lastRtt = Math.round(performance.now() - sent);
        useGame.setState({ ping: this.lastRtt });
      }
      return;
    }
    handleDirect(event);
  }

  private subscribeRoom(code: string) {
    if (!this.client || this.roomCode === code) return;
    this.dropRoomSubs();
    this.roomCode = code;
    this.roomSubs.push(this.client.subscribe(`/topic/room/${code}/state`, m => {
      setRoomState(JSON.parse(m.body) as RoomState);
    }));
    this.roomSubs.push(this.client.subscribe(`/topic/room/${code}/events`, m => {
      const event = JSON.parse(m.body) as GameEvent;
      if (event.type === 'ROOM_CLOSED') {
        this.dropRoomSubs();
        resetRoom();
        toast('The room was closed', 'info');
        return;
      }
      handleEvent(event);
    }));
  }

  private dropRoomSubs() {
    this.roomSubs.forEach(s => {
      try {
        s.unsubscribe();
      } catch {
        // connection already gone
      }
    });
    this.roomSubs = [];
    this.roomCode = null;
  }

  private startPing() {
    this.stopPing();
    this.pingTimer = setInterval(() => this.send('/game/ping', { t: performance.now(), rtt: this.lastRtt }), 2000);
  }

  private stopPing() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }
}

export const net = new Connection();
