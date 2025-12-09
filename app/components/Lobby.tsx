import { useState, useEffect, useMemo } from 'react';
import { useGameStore } from '../store';

interface LobbyProps {
  connected?: boolean;
  connect?: (name: string) => void;
  disconnect?: () => void;
  defaultName?: string;
}

export default function Lobby({ connected, connect, disconnect, defaultName }: LobbyProps) {
  const { stompClient, player, room, setRoom, setRoomSubscription } = useGameStore();
  const [rooms, setRooms] = useState<any[]>([]);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [localName, setLocalName] = useState(defaultName || '');

  // Create Room State
  const [newRoomName, setNewRoomName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');

  // Join Room State
  const [selectedRoom, setSelectedRoom] = useState<any>(null);
  const [joinPassword, setJoinPassword] = useState('');

  useEffect(() => {
    if (defaultName) setLocalName(defaultName);
  }, [defaultName]);

  useEffect(() => {
    const fetchRooms = () => {
      fetch('http://localhost:8080/api/rooms')
        .then(res => res.json())
        .then(data => setRooms(data))
        .catch(err => console.error(err));
    };

    fetchRooms();
    const interval = setInterval(fetchRooms, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!stompClient || !player) return;

    const subscription = stompClient.subscribe('/topic/room-created', (message: any) => {
      const newRoom = JSON.parse(message.body);
      setRooms(prev => {
        if (prev.find(r => r.code === newRoom.code)) return prev;
        return [...prev, newRoom];
      });

      // Auto-join if we are the host
      if (newRoom.hostId === player.id) {
        setRoom(newRoom);
        // Also subscribe to the room topic
        const sub = stompClient.subscribe(`/topic/room/${newRoom.code}`, (msg: any) => {
          const body = JSON.parse(msg.body);
          if (body.deleted) { setRoom(null); return; }
          setRoom(body);
        });
        setRoomSubscription(sub);
      }
    });

    const errorSub = stompClient.subscribe('/user/queue/errors', (msg: any) => {
      alert("Error: " + msg.body);
    });

    return () => {
      subscription.unsubscribe();
      errorSub.unsubscribe();
    };
  }, [stompClient, player]);


  const ensureConnected = () => {
    // Check both store state AND actual socket state
    if (!connected || !stompClient || !stompClient.active) {
      console.warn("Socket not active, attempting reconnect...");
      if (disconnect) disconnect(); // Clean state
      if (connect && localName) {
        connect(localName);
      } else {
        alert("Please connect first!");
      }
      return false;
    }
    if (!player) {
        console.warn("ensureConnected: Player is null, reconnecting...");
        if (disconnect) disconnect();
        if (connect && localName) connect(localName);
        return false;
    }
    return true;
  };

  const createRoom = () => {
    if (!ensureConnected()) return;
    if (!stompClient || !player) return;

    // ... logging removed for cleaner code, or kept if useful
    console.log("Creating room...", newRoomName);
// ...

    try {
      const payload = {
        player: player,
        name: newRoomName,
        isPrivate: isPrivate,
        password: isPrivate ? password : null
      };
      stompClient.publish({ destination: "/app/create", body: JSON.stringify(payload) });
    } catch (e) {
      console.error("Failed to create room:", e);
      alert("Connection error. Please reconnect.");
      if (disconnect) disconnect();
    }
  };

  const joinRoom = (code: string, roomPassword?: string) => {
    if (!code) return;
    if (!ensureConnected()) return;
    if (!stompClient || !player) return;

    // Subscribe first to get updates
    const sub = stompClient.subscribe(`/topic/room/${code}`, (message: any) => {
      const updatedRoom = JSON.parse(message.body);
      if (updatedRoom.deleted) { setRoom(null); return; }
      setRoom(updatedRoom);
    });
    setRoomSubscription(sub);

    const payload = {
      player: player,
      password: roomPassword
    };
    stompClient.publish({ destination: `/app/join/${code}`, body: JSON.stringify(payload) });
  };

  const handleJoinClick = (r: any) => {
    if (r.private) {
      setSelectedRoom(r);
      setJoinPassword('');
    } else {
      joinRoom(r.code);
    }
  };

  const submitPassword = () => {
    if (selectedRoom) {
      joinRoom(selectedRoom.code, joinPassword);
      setSelectedRoom(null);
    }
  };

  const vote = (mode: string) => {
    if (!room || !player) return;
    stompClient.publish({ destination: `/app/vote/${room.code}`, body: JSON.stringify({ mode, playerId: player.id }) });
  };

  // Host Settings Sync
  const updateSettings = (manual: boolean, balanced: boolean) => {
    if (!room || !player) return;
    stompClient.publish({
      destination: `/app/settings/${room.code}`,
      body: JSON.stringify({ playerId: player.id, manualTeamSelection: manual, balancedTeams: balanced })
    });
  };

  const joinTeam = (team: string) => {
    if (!room || !player) return;
    stompClient.publish({
      destination: `/app/team/${room.code}`,
      body: JSON.stringify({ playerId: player.id, team })
    });
  };

  const startGame = () => {
    if (!room || !player) return;
    stompClient.publish({ destination: `/app/start/${room.code}`, body: player.id });
  };

  const winningMode = useMemo(() => {
    if (!room) return "FFA";
    let max = -1;
    let mode = "FFA";
    for (const [m, count] of Object.entries(room.votes || {})) {
      if ((count as number) > max || ((count as number) === max && mode !== "FFA")) {
        max = count as number;
        mode = m;
      }
    }
    return max === 0 ? "FFA" : mode;
  }, [room]);

  const redCount = room ? Object.values(room.players).filter((p: any) => p.team === 'RED').length : 0;
  const blueCount = room ? Object.values(room.players).filter((p: any) => p.team === 'BLUE').length : 0;

  // Active Room View
  if (room) {
    const isTeamMode = winningMode === 'TDM' || winningMode === 'CTF';
    const isHost = player?.id === room.hostId;
    const manualMode = room.manualTeamSelection;

    return (
      <div className="flex flex-col items-center justify-center h-full text-white bg-gradient-to-br from-gray-900 via-black to-gray-900 font-sans">
        <div className="bg-white/10 backdrop-blur-md p-8 rounded-2xl shadow-2xl border border-white/20 w-full max-w-2xl max-h-[90vh] overflow-y-auto custom-scrollbar">
          <h2 className="text-4xl font-extrabold mb-2 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 text-center">
            {room.name || `Room: ${room.code}`}
          </h2>
          <p className="text-center text-gray-400 mb-6 font-mono text-sm">CODE: {room.code}</p>

          <div className="mb-8 bg-black/30 p-4 rounded-xl">
            <h3 className="text-xl font-semibold mb-3 text-gray-300 border-b border-gray-600 pb-2">Players</h3>
            <ul className="space-y-2 max-h-40 overflow-y-auto custom-scrollbar pr-2">
              {Object.values(room.players).map((p: any) => (
                <li key={p.id} className={`flex items-center gap-2 ${p.id === player?.id ? "text-green-400 font-bold" : "text-gray-300"}`}>
                  <div className={`w-3 h-3 rounded-full ${p.team === 'RED' ? 'bg-red-500' : p.team === 'BLUE' ? 'bg-blue-500' : 'bg-gray-500'}`} />
                  {p.name} {p.team !== 'NONE' && <span className="text-xs opacity-70">({p.team})</span>}
                  {p.id === player?.id && <span className="text-xs bg-green-900/50 px-2 py-0.5 rounded text-green-300">YOU</span>}
                  {p.id === room.hostId && <span className="text-xs bg-yellow-900/50 px-2 py-0.5 rounded text-yellow-300">HOST</span>}
                </li>
              ))}
            </ul>
          </div>

          {!room.gameStarted && (
            <div className="flex flex-col items-center gap-6 w-full">
              <div className="w-full">
                <h3 className="text-xl font-semibold mb-4 text-center text-gray-200">Vote Game Mode</h3>
                <div className="grid grid-cols-3 gap-4">
                  {['FFA', 'TDM', 'CTF'].map(m => (
                    <button key={m} onClick={() => vote(m)} className={`transition-all hover:scale-105 active:scale-95 p-4 rounded-xl font-bold shadow-lg flex flex-col items-center border ${winningMode === m ? 'border-yellow-400/50 ring-1 ring-yellow-400/30' : 'border-transparent'} ${m === 'FFA' ? 'bg-purple-900/50 hover:bg-purple-800' : m === 'TDM' ? 'bg-red-900/50 hover:bg-red-800' : 'bg-blue-900/50 hover:bg-blue-800'}`}>
                      <span className="text-2xl mb-1">{m === 'FFA' ? '⚔️' : m === 'TDM' ? '🛡️' : '🚩'}</span>
                      <span>{m}</span>
                      <span className="text-xs opacity-70 mt-1">{room.votes[m] || 0} votes</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Host Controls for Team Mode */}
              {isTeamMode && isHost && (
                <div className="w-full bg-white/5 border border-white/10 p-4 rounded-xl">
                  <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4 border-b border-gray-700 pb-2">Host Options</h4>

                  <div className="flex items-center justify-between mb-4">
                    <span className="text-gray-200 font-semibold">Team Selection</span>
                    <div className="flex bg-black/50 rounded-lg p-1 border border-gray-700">
                      <button
                        onClick={() => updateSettings(false, room.balancedTeams)}
                        className={`px-3 py-1 rounded-md text-sm font-bold transition-all ${!manualMode ? 'bg-blue-600 text-white shadow' : 'text-gray-500 hover:text-gray-300'}`}
                      >
                        Random
                      </button>
                      <button
                        onClick={() => updateSettings(true, room.balancedTeams)}
                        className={`px-3 py-1 rounded-md text-sm font-bold transition-all ${manualMode ? 'bg-blue-600 text-white shadow' : 'text-gray-500 hover:text-gray-300'}`}
                      >
                        Manual
                      </button>
                    </div>
                  </div>

                  {manualMode && (
                    <div className="flex items-center justify-between">
                      <span className="text-gray-200 font-semibold">Enforce Balance</span>
                      <label className="flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={room.balancedTeams}
                          onChange={(e) => updateSettings(manualMode, e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600 relative"></div>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* Manual Team Selection UI for All Players */}
              {isTeamMode && manualMode && (
                <div className="w-full flex gap-4">
                  <button
                    onClick={() => joinTeam('RED')}
                    className={`flex-1 py-3 rounded-xl font-bold border transition-all ${player?.team === 'RED' ? 'bg-red-600 border-red-400 shadow-[0_0_15px_rgba(220,38,38,0.5)]' : 'bg-red-900/40 border-red-800 hover:bg-red-800'}`}
                  >
                    Join Red ({redCount})
                  </button>
                  <button
                    onClick={() => joinTeam('BLUE')}
                    className={`flex-1 py-3 rounded-xl font-bold border transition-all ${player?.team === 'BLUE' ? 'bg-blue-600 border-blue-400 shadow-[0_0_15px_rgba(37,99,235,0.5)]' : 'bg-blue-900/40 border-blue-800 hover:bg-blue-800'}`}
                  >
                    Join Blue ({blueCount})
                  </button>
                </div>
              )}

              <div className="mt-4 w-full border-t border-gray-700 pt-6 flex flex-col items-center gap-4">
                {isHost ? (
                  <>
                    <p className="text-green-400 text-sm font-bold">You are the Host. Start when ready.</p>
                    <div className="flex gap-4 w-full justify-center">
                        <button 
                            onClick={() => {
                                if (confirm("DELETE ROOM?")) {
                                    stompClient?.publish({ destination: `/app/delete/${room.code}`, body: player.id });
                                }
                            }} 
                            className="px-6 py-3 rounded-lg bg-red-900/50 hover:bg-red-800 border border-red-700 font-bold text-red-200 transition-all"
                        >
                            DELETE ROOM
                        </button>
                        <button onClick={startGame} className="px-8 py-3 rounded-lg bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 font-bold shadow-lg shadow-green-900/20 transition-all transform hover:scale-105">
                        START GAME
                        </button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <p className="text-gray-400 text-sm animate-pulse">Waiting for host to start...</p>
                    <button 
                        onClick={() => {
                            if (stompClient && player) {
                                stompClient.publish({ destination: `/app/leave/${room.code}`, body: player.id });
                            }
                        }}
                        className="px-6 py-2 rounded-lg bg-red-900/30 hover:bg-red-900/50 border border-red-800/50 text-red-300 text-sm font-bold transition-all"
                    >
                        LEAVE ROOM
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Dashboard / Lobby List View (unchanged logic)
  return (
    <div className="h-full w-full text-white bg-black flex flex-col font-sans overflow-hidden">
      {/* Header / Navbar */}
      <header className="h-20 bg-white/5 border-b border-white/10 flex items-center justify-between px-8 backdrop-blur-md z-10">
        <div className="flex items-center gap-3">
          <div className="text-4xl">🔫</div>
          <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-600 tracking-tight">SHOOTER.IO</h1>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center bg-black/50 border border-gray-700 rounded-full px-4 py-2 gap-3 transition-colors hover:bg-black/70">
            <div className={`w-3 h-3 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            {connected ? (
              <div className="flex items-center gap-2 group cursor-pointer" onClick={() => disconnect && disconnect()} >
                <span className="font-bold text-gray-200">{localName}</span>
                <span className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-400 hover:text-white text-sm" title="Edit Name">✏️</span>
              </div>
            ) : (
              <input
                type="text"
                className="bg-transparent border-none outline-none text-white placeholder-gray-500 w-32 focus:w-48 transition-all"
                placeholder="Your Nickname"
                value={localName}
                onChange={(e) => setLocalName(e.target.value)}
                onBlur={() => { if (localName && connect) connect(localName); }}
                onKeyDown={(e) => { if (e.key === 'Enter' && localName && connect) connect(localName); }}
              />
            )}
          </div>
          {!connected && localName && (
            <button
              onClick={() => connect && connect(localName)}
              className="bg-blue-600 hover:bg-blue-500 px-4 py-2 rounded-full font-bold text-sm transition-transform active:scale-95"
            >
              CONNECT
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex p-6 gap-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-blue-900/20 via-black to-black -z-10 pointer-events-none" />

        {/* Sidebar: Create Room */}
        <div className="w-1/3 max-w-sm flex flex-col gap-6">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 shadow-xl backdrop-blur-sm h-full flex flex-col">
            <div className="flex items-center gap-3 mb-6">
              <div className="bg-blue-600/20 p-3 rounded-xl text-blue-400">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
              </div>
              <h2 className="text-2xl font-bold">Create Room</h2>
            </div>

            <div className="space-y-4 flex-1">
              <div>
                <label className="text-xs uppercase text-gray-500 font-bold tracking-wider mb-1 block">Room Name</label>
                <input
                  type="text"
                  className="w-full bg-black/40 border border-gray-700 rounded-lg px-4 py-3 text-white focus:border-blue-500 focus:outline-none transition-colors"
                  placeholder="My Awesome Server"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                />
              </div>

              <div
                className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${isPrivate ? 'bg-blue-600/10 border-blue-500/50' : 'bg-black/20 border-gray-700 hover:border-gray-600'}`}
                onClick={() => setIsPrivate(!isPrivate)}
              >
                <span className="font-semibold text-gray-300">Private Room</span>
                <div className={`w-6 h-6 rounded-md border flex items-center justify-center ${isPrivate ? 'bg-blue-500 border-blue-500' : 'border-gray-600'}`}>
                  {isPrivate && <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                </div>
              </div>

              {isPrivate && (
                <div className="animate-fade-in-down">
                  <label className="text-xs uppercase text-gray-500 font-bold tracking-wider mb-1 block">Password</label>
                  <input
                    type="password"
                    className="w-full bg-black/40 border border-gray-700 rounded-lg px-4 py-3 text-white focus:border-blue-500 focus:outline-none"
                    placeholder="Secret123"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              )}
            </div>

            <button
              onClick={createRoom}
              disabled={!connected}
              className={`w-full py-4 rounded-xl font-bold text-lg shadow-lg flex items-center justify-center gap-2 transition-all ${connected
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 hover:scale-[1.02] active:scale-[0.98]'
                : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                }`}
            >
              {connected ? 'Create & Play' : 'Connect to Create'}
            </button>
          </div>
        </div>

        {/* Main Area: Room List */}
        <div className="flex-1 flex flex-col gap-6">
          {/* Join by Code Bar */}
          <div className="h-16 bg-white/5 border border-white/10 rounded-2xl flex items-center p-2 pl-6 gap-4 shadow-lg">
            <span className="text-gray-400 font-bold text-sm uppercase tracking-wider whitespace-nowrap">Join by Code</span>
            <div className="h-8 w-[1px] bg-white/10"></div>
            <input
              type="text"
              placeholder="ENTER CODE"
              className="bg-transparent border-none outline-none text-xl font-mono text-white placeholder-gray-600 flex-1 uppercase"
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
            />
            <button
              onClick={() => joinRoom(roomCodeInput)}
              disabled={!roomCodeInput}
              className="bg-white/10 hover:bg-white/20 px-6 h-full rounded-xl font-bold text-sm transition-colors disabled:opacity-50"
            >
              GO
            </button>
          </div>

          {/* Rooms Grid */}
          <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl p-6 shadow-xl relative overflow-hidden flex flex-col text-sm">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <span className="text-green-400">●</span> Live Servers
              </h2>
              <span className="text-sm text-gray-500 font-mono">{rooms.length} Online</span>
            </div>

            <div className="flex-1 overflow-y-auto pr-2 space-y-3 custom-scrollbar">
              {rooms.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-500 opacity-50">
                  <div className="text-6xl mb-4">📡</div>
                  <p className="text-xl">No servers found</p>
                  <p className="text-sm">Be the first to create one!</p>
                </div>
              ) : (
                rooms.map(r => (
                  <div key={r.code} className="group flex items-center justify-between bg-black/40 border border-white/5 hover:border-blue-500/50 p-4 rounded-xl transition-all hover:bg-white/5">
                    <div className="flex items-center gap-4">
                      <div className="bg-gray-800 p-3 rounded-lg text-2xl group-hover:bg-blue-900/30 transition-colors">
                        {r.gameMode === 'TDM' ? '🛡️' : r.gameMode === 'CTF' ? '🚩' : '⚔️'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-lg text-white group-hover:text-blue-400 transition-colors">{r.name}</h3>
                          {r.private && <span className="px-2 py-0.5 bg-yellow-900/50 text-yellow-500 text-xs rounded border border-yellow-700/50">PRIVATE</span>}
                        </div>
                        <div className="flex gap-4 text-xs text-gray-500 font-mono mt-1">
                          <span>CODE: {r.code}</span>
                          <span className="text-gray-600">|</span>
                          <span>{r.gameMode}</span>
                          <span className="text-gray-600">|</span>
                          <span>{Object.keys(r.players).length} PLAYERS</span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleJoinClick(r)}
                      className="opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0 bg-blue-600 hover:bg-blue-500 px-6 py-2 rounded-lg font-bold shadow-lg transition-all"
                    >
                      JOIN
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Password Modal */}
      {selectedRoom && (
        <div className="absolute inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-gray-900 border border-white/10 p-8 rounded-2xl w-full max-w-md shadow-2xl transform scale-100 transition-all">
            <h3 className="text-2xl font-bold mb-2">Private Room</h3>
            <p className="text-gray-400 mb-6">Enter password for <span className="text-white font-bold">{selectedRoom.name}</span></p>

            <input
              type="password"
              autoFocus
              className="w-full bg-black/50 border border-gray-600 rounded-lg px-4 py-3 text-white focus:border-blue-500 focus:outline-none mb-6 text-lg tracking-widest"
              placeholder="Password..."
              value={joinPassword}
              onChange={(e) => setJoinPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitPassword()}
            />

            <div className="flex gap-3">
              <button onClick={() => setSelectedRoom(null)} className="flex-1 bg-white/5 hover:bg-white/10 py-3 rounded-xl font-bold transition-colors">Cancel</button>
              <button onClick={submitPassword} className="flex-1 bg-blue-600 hover:bg-blue-500 py-3 rounded-xl font-bold shadow-lg transition-colors">Join Room</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
