import { useState, useEffect } from 'react';
import { useGameStore } from '../store';

export default function Lobby() {
  const { stompClient, player, room, setRoom, setRoomSubscription } = useGameStore();
  const [rooms, setRooms] = useState<any[]>([]);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  
  // Create Room State
  const [newRoomName, setNewRoomName] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [password, setPassword] = useState('');

  // Join Room State
  const [selectedRoom, setSelectedRoom] = useState<any>(null);
  const [joinPassword, setJoinPassword] = useState('');

  useEffect(() => {
    fetch('http://10.142.227.103:8080/api/rooms')
      .then(res => res.json())
      .then(data => setRooms(data))
      .catch(err => console.error(err));
  }, []);

  useEffect(() => {
    if (!stompClient || !player) return;

    const subscription = stompClient.subscribe('/topic/room-created', (message: any) => {
       const newRoom = JSON.parse(message.body);
       setRooms(prev => [...prev, newRoom]);
       
       // Auto-join if we are the host
       if (newRoom.hostId === player.id) {
           setRoom(newRoom);
           // Also subscribe to the room topic
           const sub = stompClient.subscribe(`/topic/room/${newRoom.code}`, (msg: any) => {
              setRoom(JSON.parse(msg.body));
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

  const createRoom = () => {
    if (!stompClient || !player) return;
    const payload = {
        player: player,
        name: newRoomName,
        isPrivate: isPrivate,
        password: isPrivate ? password : null
    };
    stompClient.publish({ destination: "/app/create", body: JSON.stringify(payload) });
  };

  const joinRoom = (code: string, roomPassword?: string) => {
    if (!code) return;
    
    // Subscribe first to get updates
    const sub = stompClient.subscribe(`/topic/room/${code}`, (message: any) => {
      const updatedRoom = JSON.parse(message.body);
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

  const startGame = () => {
      if (!room || !player) return;
      stompClient.publish({ destination: `/app/start/${room.code}`, body: player.id });
  }

  if (room) {
    // ... (Room View - same as before but maybe show room name)
    return (
      <div className="flex flex-col items-center justify-center h-full text-white bg-gradient-to-br from-gray-900 via-black to-gray-900 font-sans">
        <div className="bg-white/10 backdrop-blur-md p-8 rounded-2xl shadow-2xl border border-white/20 w-full max-w-2xl">
            <h2 className="text-4xl font-extrabold mb-2 text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 text-center">
                {room.name || `Room: ${room.code}`}
            </h2>
            <p className="text-center text-gray-400 mb-6 font-mono text-sm">CODE: {room.code}</p>
            
            <div className="mb-8 bg-black/30 p-4 rounded-xl">
              <h3 className="text-xl font-semibold mb-3 text-gray-300 border-b border-gray-600 pb-2">Players</h3>
              <ul className="space-y-2">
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
              <div className="flex flex-col items-center gap-6">
                <div className="w-full">
                    <h3 className="text-xl font-semibold mb-4 text-center text-gray-200">Vote Game Mode</h3>
                    <div className="grid grid-cols-3 gap-4">
                      <button onClick={() => vote('FFA')} className="transition-all hover:scale-105 active:scale-95 bg-gradient-to-r from-purple-600 to-purple-800 hover:from-purple-500 hover:to-purple-700 p-4 rounded-xl font-bold shadow-lg flex flex-col items-center">
                        <span className="text-2xl mb-1">⚔️</span>
                        <span>FFA</span>
                        <span className="text-xs opacity-70 mt-1">{room.votes['FFA'] || 0} votes</span>
                      </button>
                      <button onClick={() => vote('TDM')} className="transition-all hover:scale-105 active:scale-95 bg-gradient-to-r from-red-600 to-red-800 hover:from-red-500 hover:to-red-700 p-4 rounded-xl font-bold shadow-lg flex flex-col items-center">
                        <span className="text-2xl mb-1">🛡️</span>
                        <span>TDM</span>
                        <span className="text-xs opacity-70 mt-1">{room.votes['TDM'] || 0} votes</span>
                      </button>
                      <button onClick={() => vote('CTF')} className="transition-all hover:scale-105 active:scale-95 bg-gradient-to-r from-blue-600 to-blue-800 hover:from-blue-500 hover:to-blue-700 p-4 rounded-xl font-bold shadow-lg flex flex-col items-center">
                        <span className="text-2xl mb-1">🚩</span>
                        <span>CTF</span>
                        <span className="text-xs opacity-70 mt-1">{room.votes['CTF'] || 0} votes</span>
                      </button>
                    </div>
                </div>
                
                <div className="mt-4 w-full border-t border-gray-700 pt-6 flex flex-col items-center">
                    {player?.id === room.hostId ? (
                        <>
                            <p className="text-green-400 mb-4 text-sm font-bold">You are the Host. Start when ready.</p>
                            <button onClick={startGame} className="px-8 py-3 rounded-lg bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 font-bold shadow-lg shadow-green-900/20 transition-all transform hover:scale-105">
                                START GAME
                            </button>
                        </>
                    ) : (
                        <p className="text-gray-400 mb-4 text-sm animate-pulse">Waiting for host to start...</p>
                    )}
                </div>
              </div>
            )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center h-full text-white bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-gray-800 via-gray-900 to-black p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Create Room Section */}
          <div className="p-8 bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 shadow-xl flex flex-col justify-center items-center text-center hover:bg-white/10 transition-colors">
            <div className="bg-green-500/20 p-4 rounded-full mb-4">
                <span className="text-4xl">🎮</span>
            </div>
            <h2 className="text-3xl font-bold mb-6">Create Room</h2>
            
            <div className="w-full space-y-4 mb-6">
                <input 
                    type="text" 
                    placeholder="Room Name (Optional)" 
                    className="w-full bg-black/50 border border-gray-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-green-500"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                />
                <div className="flex items-center justify-center gap-2 cursor-pointer" onClick={() => setIsPrivate(!isPrivate)}>
                    <div className={`w-5 h-5 rounded border ${isPrivate ? 'bg-green-500 border-green-500' : 'border-gray-500'}`}>
                        {isPrivate && <span className="text-black font-bold text-xs flex justify-center items-center h-full">✓</span>}
                    </div>
                    <span className="text-gray-300 select-none">Private Room</span>
                </div>
                {isPrivate && (
                    <input 
                        type="password" 
                        placeholder="Set Password" 
                        className="w-full bg-black/50 border border-gray-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-green-500"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                )}
            </div>

            <button
              onClick={createRoom}
              className="w-full bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 py-3 rounded-xl font-bold text-lg shadow-lg transform transition hover:-translate-y-1"
            >
              Create New Room
            </button>
          </div>

          {/* Join Room Section */}
          <div className="p-8 bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 shadow-xl flex flex-col relative">
            <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                <span>🚀</span> Available Rooms
            </h2>
            
            <div className="flex-1 overflow-y-auto max-h-60 mb-4 pr-2 custom-scrollbar">
                {rooms.length === 0 ? (
                    <div className="text-center text-gray-500 py-8 italic">No active rooms found. Create one!</div>
                ) : (
                    <ul className="space-y-2">
                        {rooms.map(r => (
                            <li key={r.code} className="flex justify-between items-center bg-black/40 p-3 rounded-lg border border-white/5 hover:border-blue-500/50 transition-colors group">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-white">{r.name || `Room ${r.code}`}</span>
                                        {r.private && <span className="text-xs text-yellow-500" title="Private">🔒</span>}
                                    </div>
                                    <div className="text-xs text-gray-500 font-mono">Code: {r.code} • {Object.keys(r.players).length} Players</div>
                                </div>
                                <button 
                                    onClick={() => handleJoinClick(r)} 
                                    className="bg-blue-600/80 hover:bg-blue-500 px-4 py-1.5 rounded-md text-sm font-semibold transition-all opacity-0 group-hover:opacity-100 translate-x-2 group-hover:translate-x-0"
                                >
                                    Join
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            
            <div className="border-t border-gray-700 pt-4">
                <label className="text-xs text-gray-400 uppercase font-bold tracking-wider mb-2 block">Join by Code</label>
                <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="ENTER CODE"
                      className="flex-1 bg-black/50 border border-gray-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500 font-mono"
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    />
                    <button
                      onClick={() => joinRoom(roomCodeInput)}
                      className="bg-blue-600 hover:bg-blue-500 px-6 py-2 rounded-lg font-bold transition-colors"
                    >
                      GO
                    </button>
                </div>
            </div>

            {/* Password Modal Overlay */}
            {selectedRoom && (
                <div className="absolute inset-0 bg-black/90 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center p-6 z-10">
                    <h3 className="text-xl font-bold mb-4">Enter Password</h3>
                    <p className="text-gray-400 mb-4 text-sm">Room: {selectedRoom.name}</p>
                    <input 
                        type="password" 
                        placeholder="Password" 
                        className="w-full bg-gray-800 border border-gray-600 rounded-lg px-4 py-2 text-white mb-4 focus:outline-none focus:border-blue-500"
                        value={joinPassword}
                        onChange={(e) => setJoinPassword(e.target.value)}
                    />
                    <div className="flex gap-2 w-full">
                        <button onClick={() => setSelectedRoom(null)} className="flex-1 bg-gray-600 hover:bg-gray-500 py-2 rounded-lg font-bold">Cancel</button>
                        <button onClick={submitPassword} className="flex-1 bg-blue-600 hover:bg-blue-500 py-2 rounded-lg font-bold">Join</button>
                    </div>
                </div>
            )}
          </div>
      </div>
    </div>
  );
}
