import * as THREE from 'three';

/** The first-person weapon lives in its own scene and camera so it never clips into walls. */
export const viewmodel = {
  scene: new THREE.Scene(),
  camera: new THREE.PerspectiveCamera(60, 1, 0.01, 20),
};
