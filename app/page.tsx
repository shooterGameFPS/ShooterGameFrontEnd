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
  const [connected, setConnected] = useState(false);
  const { player, setPlayer, setSocket, room } = useGameStore();

  const connect = () => {
    if (!name) return;
    
    const client = new Client({
        webSocketFactory: () => new SockJS('http://10.142.227.103:8080/ws'),
        onConnect: () => {
            setConnected(true);
            const newPlayer = {
                id: uuidv4(),
                name: name,
                x: 0,
                y: 3,
                z: 48,
                rotationY: 0,
                health: 100,
                team: 'NONE',
                hasFlag: false,
                kills: 0,
                deaths: 0,
                assists: 0,
                ping: 0,
                animationState: 'IDLE' as 'IDLE' | 'WALK' | 'RUN' | 'JUMP' | 'CROUCH'
            };
            setPlayer(newPlayer);
            // We need to pass the client to the store, but the store expects a certain shape.
            // Let's update the store to accept the Client object or adapt it.
            // For now, we'll pass the client as 'stompClient' and the socket is hidden.
            setSocket(null, client); 
        },
        onStompError: (frame) => {
            console.error('Broker reported error: ' + frame.headers['message']);
            console.error('Additional details: ' + frame.body);
        }
    });
    
    client.activate();
  };

  if (!connected) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-black text-white bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-gray-800 via-gray-900 to-black">
        <div className="p-10 bg-white/5 backdrop-blur-lg rounded-3xl border border-white/10 shadow-2xl flex flex-col items-center w-full max-w-md">
            <div className="mb-8 text-6xl animate-bounce">🔫</div>
            <h1 className="text-5xl font-extrabold mb-8 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-600">
                SHOOTER.IO
            </h1>
            <div className="w-full relative group">
                <input
                  type="text"
                  placeholder="Enter your nickname..."
                  className="w-full px-6 py-4 bg-black/50 border border-gray-600 rounded-xl text-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/50 transition-all text-lg text-center"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && connect()}
                />
            </div>
            <button
              onClick={connect}
              className="mt-6 w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 py-4 rounded-xl font-bold text-xl shadow-lg shadow-blue-900/30 transform transition hover:-translate-y-1 active:scale-95"
            >
              PLAY NOW
            </button>
        </div>
      </div>
    );
  }

  return (
    <main className="h-screen w-screen bg-black overflow-hidden">
      {room?.gameStarted ? (
        <GameCanvas />
      ) : (
        <Lobby />
      )}
    </main>
  );
}
