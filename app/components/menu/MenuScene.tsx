'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense } from 'react';
import * as THREE from 'three';
import { useGame } from '../../lib/store';
import Atmosphere from '../game/Atmosphere';
import PostFX from '../game/PostFX';
import Village from '../game/Village';

function Orbit() {
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime * 0.035 + 0.6;
    camera.position.set(Math.sin(t) * 24, 9.5 + Math.sin(t * 0.7) * 1.5, Math.cos(t) * 24);
    camera.lookAt(0, 3, 0);
  });
  return null;
}

/** Slow cinematic fly-around of the village behind the menus. */
export default function MenuScene() {
  const config = useGame(s => s.config);
  const quality = useGame(s => (s.settings.quality === 'ultra' || s.settings.quality === 'high' ? 'medium' : s.settings.quality));
  if (!config) return null;
  return (
    <div className="pointer-events-none fixed inset-0">
      <Canvas
        shadows={quality !== 'low' ? 'soft' : false}
        dpr={[0.75, 1]}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        camera={{ fov: 55, near: 0.1, far: 600, position: [20, 10, 20] }}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
        }}
      >
        <Suspense fallback={null}>
          <Atmosphere quality={quality} />
          <Village map={config.map} quality={quality} />
        </Suspense>
        <Orbit />
        <PostFX quality={quality} withViewModel={false} />
      </Canvas>
    </div>
  );
}
