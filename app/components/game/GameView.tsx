'use client';

import { Sky } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { useGame } from '../../lib/store';
import Hud from '../hud/Hud';
import Effects from './Effects';
import LocalPlayer from './LocalPlayer';
import Objectives from './Objectives';
import Players from './Players';
import ViewModelLayer from './ViewModel';
import World from './World';

export function requestLock() {
  const canvas = document.querySelector<HTMLCanvasElement>('#game-root canvas');
  const ui = useGame.getState().ui;
  if (!canvas || ui.buyOpen || ui.chat || document.pointerLockElement === canvas) return;
  const result = canvas.requestPointerLock() as unknown;
  if (result instanceof Promise) result.catch(() => undefined);
}

export default function GameView() {
  const config = useGame(s => s.config);
  if (!config) return null;
  const map = config.map;
  return (
    <div id="game-root" className="fixed inset-0 select-none overflow-hidden bg-black" onContextMenu={e => e.preventDefault()}>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 78, near: 0.05, far: 400, position: [0, 2, 0] }}
        onPointerDown={requestLock}
      >
        <color attach="background" args={['#a9c7e2']} />
        <fog attach="fog" args={['#c3d4e4', 50, 170]} />
        <Sky sunPosition={[60, 35, 30]} turbidity={5} rayleigh={1.1} mieCoefficient={0.004} />
        <hemisphereLight args={['#dbeafe', '#6b5a45', 1.7]} />
        <ambientLight intensity={0.55} />
        <directionalLight
          castShadow
          position={[28, 42, 18]}
          intensity={2.4}
          color="#fff4e0"
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-36}
          shadow-camera-right={36}
          shadow-camera-top={36}
          shadow-camera-bottom={-36}
          shadow-camera-near={1}
          shadow-camera-far={120}
          shadow-bias={-0.0005}
        />
        <Suspense fallback={null}>
          <World map={map} />
        </Suspense>
        <Objectives map={map} />
        <Players />
        <LocalPlayer map={map} />
        <Effects />
        <ViewModelLayer />
      </Canvas>
      <Hud map={map} />
    </div>
  );
}
