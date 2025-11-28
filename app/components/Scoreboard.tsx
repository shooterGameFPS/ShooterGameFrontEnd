import { useEffect, useState } from 'react';
import { useGameStore } from '../store';

export default function Scoreboard() {
  const { room, player } = useGameStore();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        setVisible(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        setVisible(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  if (!visible || !room) return null;

  const players = Object.values(room.players);

  const renderTable = (teamPlayers: any[], title?: string, colorClass?: string) => (
    <div className="mb-4 w-full">
      {title && <h3 className={`text-xl font-bold mb-2 ${colorClass}`}>{title}</h3>}
      <table className="w-full bg-black/80 text-white rounded-lg overflow-hidden">
        <thead className="bg-white/10">
          <tr>
            <th className="p-2 text-left">Name</th>
            <th className="p-2 text-center">Kills</th>
            <th className="p-2 text-center">Deaths</th>
            <th className="p-2 text-center">Assists</th>
            <th className="p-2 text-center">Ping</th>
          </tr>
        </thead>
        <tbody>
          {teamPlayers.sort((a, b) => b.kills - a.kills).map((p) => (
            <tr key={p.id} className={`border-b border-white/5 ${p.id === player?.id ? 'bg-white/20' : ''}`}>
              <td className="p-2 flex items-center gap-2">
                 {p.id === room.hostId && <span className="text-xs bg-yellow-600 px-1 rounded">HOST</span>}
                 {p.name}
              </td>
              <td className="p-2 text-center">{p.kills}</td>
              <td className="p-2 text-center">{p.deaths}</td>
              <td className="p-2 text-center">{p.assists}</td>
              <td className="p-2 text-center text-green-400">{p.ping}ms</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-4xl p-8">
        <h2 className="text-3xl font-bold text-white text-center mb-6 drop-shadow-lg">SCOREBOARD - {room.gameMode}</h2>
        
        {room.gameMode === 'FFA' ? (
           renderTable(players)
        ) : (
          <div className="flex gap-8 w-full">
             <div className="flex-1">
                {renderTable(players.filter((p: any) => p.team === 'RED'), 'RED TEAM', 'text-red-500')}
             </div>
             <div className="flex-1">
                {renderTable(players.filter((p: any) => p.team === 'BLUE'), 'BLUE TEAM', 'text-blue-500')}
             </div>
          </div>
        )}
      </div>
    </div>
  );
}
