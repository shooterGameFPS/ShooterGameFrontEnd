'use client';

import { useState, useEffect } from 'react';
import { useGameStore } from './store';
import SockJS from 'sockjs-client';
import { Client } from '@stomp/stompjs';
import { v4 as uuidv4 } from 'uuid';
import Lobby from './components/Lobby';
import GameCanvas from './components/GameCanvas';

export default function Home() {
  const [name, setName] = useState('');
  const { player, setPlayer, setSocket, room, connected, setConnected, stompClient } = useGameStore();

  const connect = (userName: string) => {
    if (!userName) return;
    localStorage.setItem('shooter_nickname', userName);
    setName(userName);

    // Cleanup existing connection if any
    if (stompClient && stompClient.active) {
      stompClient.deactivate();
    }

    const client = new Client({
      webSocketFactory: () => new SockJS('http://localhost:8080/ws'),
      onConnect: () => {
        setConnected(true);
        const newPlayer = {
          id: uuidv4(),
          name: userName,
          x: 0,
          y: 3,
          z: 48,
          rotationY: 0,
          health: 100,
          team: 'NONE',
          hasFlag: false,
          hasBomb: false,
          kills: 0,
          deaths: 0,
          assists: 0,
          ping: 0,
          animationState: 'IDLE' as 'IDLE' | 'WALK' | 'RUN' | 'JUMP' | 'CROUCH'
        };
        setPlayer(newPlayer);
        setSocket(null, client);
      },
      onStompError: (frame) => {
        console.error('Broker reported error: ' + frame.headers['message']);
        console.error('Additional details: ' + frame.body);
      },
      onWebSocketClose: () => {
        console.log("WebSocket connection closed");
        setConnected(false);
      },
      // Keep alive config
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
      reconnectDelay: 5000,
    });

    client.activate();
  };

  useEffect(() => {
    const savedName = localStorage.getItem('shooter_nickname');
    if (savedName) {
      setName(savedName);
      // Auto-connect on load (F5 fix)
      // Only connect if not already connected (though on mount store is empty usually)
      connect(savedName);
    }
  }, []);

  const disconnect = () => {
    const { stompClient } = useGameStore.getState();
    if (stompClient) {
      stompClient.deactivate();
    }
    setConnected(false);
    setPlayer(null);
  };

  return (
    <main className="h-screen w-screen bg-black overflow-hidden">
      {room?.gameStarted ? (
        <GameCanvas />
      ) : (
        <Lobby
          connected={connected}
          connect={connect}
          disconnect={disconnect}
          defaultName={name}
        />
      )}
    </main>
  );
}
