'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { N8AOPostPass } from 'n8ao';
import {
  BloomEffect, BrightnessContrastEffect, ClearPass, EffectComposer, EffectPass, HueSaturationEffect, NoiseEffect,
  BlendFunction, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from 'postprocessing';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { QUALITY, type GraphicsQuality } from '../../lib/settings';
import { viewmodel } from './viewmodelScene';

/**
 * Takes over rendering: world pass, ambient occlusion, first-person weapon pass, then a
 * cinematic grade (bloom, filmic tone mapping, subtle desaturation, vignette and grain).
 */
export default function PostFX({ quality, withViewModel }: { quality: GraphicsQuality; withViewModel: boolean }) {
  const { gl, scene, camera, size } = useThree();
  const q = QUALITY[quality];

  const composer = useMemo(() => {
    gl.toneMapping = THREE.NoToneMapping;
    const c = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType, multisampling: q.msaa });
    c.addPass(new RenderPass(scene, camera));
    if (q.ao) {
      const ao = new N8AOPostPass(scene, camera, size.width, size.height);
      Object.assign(ao.configuration, {
        aoRadius: 1.6, distanceFalloff: 0.9, intensity: 2.6, aoSamples: q.aoSamples, denoiseSamples: 8,
        denoiseRadius: 10, halfRes: q.aoHalf, gammaCorrection: false,
      });
      c.addPass(ao);
    }
    if (withViewModel) {
      c.addPass(new ClearPass(false, true, false));
      const vm = new RenderPass(viewmodel.scene, viewmodel.camera);
      vm.clear = false;
      vm.ignoreBackground = true;
      c.addPass(vm);
    }
    const effects = [
      ...(q.bloom ? [new BloomEffect({ intensity: 0.55, luminanceThreshold: 0.92, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.7 })] : []),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
      new BrightnessContrastEffect({ brightness: 0.0, contrast: 0.08 }),
      new HueSaturationEffect({ saturation: -0.12 }),
      new VignetteEffect({ offset: 0.32, darkness: 0.55 }),
      new NoiseEffect({ premultiply: true, blendFunction: BlendFunction.SCREEN }),
      ...(q.msaa === 0 && quality !== 'low' ? [new SMAAEffect()] : []),
    ];
    const noise = effects.find(e => e instanceof NoiseEffect) as NoiseEffect | undefined;
    if (noise) noise.blendMode.opacity.value = 0.035;
    c.addPass(new EffectPass(camera, ...effects));
    return c;
    // size is applied separately below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, quality, withViewModel]);

  useEffect(() => {
    composer.setSize(size.width, size.height);
  }, [composer, size]);

  // Dispose only when the composer is really gone: React (StrictMode in development) may run this
  // cleanup and then remount with the same composer, and dispose() empties its pass list.
  const live = useRef<unknown>(null);
  useEffect(() => {
    live.current = composer;
    return () => {
      live.current = null;
      setTimeout(() => {
        if (live.current !== composer) composer.dispose();
      }, 0);
    };
  }, [composer]);

  useFrame((_, delta) => {
    gl.toneMappingExposure = 1.05;
    viewmodel.camera.aspect = size.width / Math.max(1, size.height);
    viewmodel.camera.updateProjectionMatrix();
    composer.render(delta);
  }, 1);

  return null;
}
