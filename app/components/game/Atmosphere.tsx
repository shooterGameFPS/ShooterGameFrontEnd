'use client';

import { useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { QUALITY, type GraphicsQuality } from '../../lib/settings';

/**
 * Image-based lighting from a Poly Haven HDRI, a high-resolution sky backdrop, a soft
 * overcast sun with shadows and distance fog.
 */
export default function Atmosphere({ quality }: { quality: GraphicsQuality }) {
  const { scene } = useThree();
  const hdr = useLoader(HDRLoader, '/assets/hdri/sky_1k.hdr');
  const sky = useLoader(THREE.TextureLoader, '/assets/hdri/sky_bg.webp');
  const shadowSize = QUALITY[quality].shadows;

  useLayoutEffect(() => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    sky.mapping = THREE.EquirectangularReflectionMapping;
    sky.colorSpace = THREE.SRGBColorSpace;
    scene.environment = hdr;
    scene.environmentIntensity = 0.85;
    scene.background = sky;
    scene.backgroundIntensity = 1.35;
    scene.fog = new THREE.FogExp2('#9ba3a7', 0.0075);
    return () => {
      scene.environment = null;
      scene.background = null;
      scene.fog = null;
    };
  }, [hdr, sky, scene]);

  return (
    <directionalLight
      castShadow={shadowSize > 0}
      position={[-26, 44, 30]}
      intensity={1.9}
      color="#ffe6cc"
      shadow-mapSize={[shadowSize || 512, shadowSize || 512]}
      shadow-camera-left={-38}
      shadow-camera-right={38}
      shadow-camera-top={38}
      shadow-camera-bottom={-38}
      shadow-camera-near={1}
      shadow-camera-far={140}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
    />
  );
}
