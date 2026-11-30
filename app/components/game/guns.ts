import * as THREE from 'three';

/**
 * Procedural, real-scale weapon models built from extruded side profiles and turned parts.
 *
 * Conventions: metres, barrel along -Z, up is +Y, origin at the top of the pistol grip.
 * Profiles are written as (u, v) pairs where u points toward the muzzle.
 */

export interface GunSpec {
  group: THREE.Group;
  /** Bullet origin for flashes and tracers. */
  muzzle: THREE.Vector3;
  /** Where the right hand holds the grip. */
  rightHand: THREE.Vector3;
  /** Where the left hand supports the weapon, if two-handed. */
  leftHand: THREE.Vector3 | null;
  /** Ejection port, for spent casings. */
  ejection: THREE.Vector3;
  /** Height of the sight line above the origin, for aiming down sights. */
  sightHeight: number;
  /** Distance of the rear sight behind the origin (positive = toward the stock). */
  sightBack: number;
}

// ------------------------------------------------------------------ materials

let materials: ReturnType<typeof createMaterials> | null = null;

function noiseTexture(size: number, base: number, spread: number, streak = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const row = streak ? (Math.sin(y * 0.9) + Math.sin(y * 0.23) * 2) * spread * 0.25 : 0;
    for (let x = 0; x < size; x++) {
      const v = Math.max(0, Math.min(255, base + (Math.random() - 0.5) * spread + row));
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function woodTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = Math.sin(y * 0.35 + Math.sin(x * 0.04) * 4 + Math.sin(x * 0.011) * 9) * 0.5 + 0.5;
      const fleck = Math.random() * 0.08;
      const r = 120 + grain * 55 - fleck * 120;
      const g = 62 + grain * 30 - fleck * 60;
      const b = 28 + grain * 14 - fleck * 30;
      const i = (y * size + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(4, 4);
  return tex;
}

function createMaterials() {
  const metalRough = noiseTexture(128, 110, 70);
  metalRough.repeat.set(6, 6);
  const polyRough = noiseTexture(128, 150, 50);
  polyRough.repeat.set(10, 10);
  return {
    steel: new THREE.MeshStandardMaterial({ color: '#2b2e33', metalness: 0.85, roughness: 0.42, roughnessMap: metalRough }),
    blued: new THREE.MeshStandardMaterial({ color: '#1a1c20', metalness: 0.9, roughness: 0.3, roughnessMap: metalRough }),
    worn: new THREE.MeshStandardMaterial({ color: '#4a4d52', metalness: 0.9, roughness: 0.35, roughnessMap: metalRough }),
    anodized: new THREE.MeshStandardMaterial({ color: '#23252a', metalness: 0.55, roughness: 0.5, roughnessMap: metalRough }),
    polymer: new THREE.MeshStandardMaterial({ color: '#1d1e20', metalness: 0.05, roughness: 0.65, roughnessMap: polyRough }),
    olive: new THREE.MeshStandardMaterial({ color: '#4c5638', metalness: 0.05, roughness: 0.7, roughnessMap: polyRough }),
    tan: new THREE.MeshStandardMaterial({ color: '#8a7656', metalness: 0.05, roughness: 0.7, roughnessMap: polyRough }),
    wood: new THREE.MeshStandardMaterial({ map: woodTexture(), metalness: 0, roughness: 0.55 }),
    bakelite: new THREE.MeshStandardMaterial({ color: '#5a2414', metalness: 0.1, roughness: 0.45 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#141414', metalness: 0, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ color: '#0b1d2e', metalness: 1, roughness: 0.04, emissive: '#06101a' }),
    blade: new THREE.MeshStandardMaterial({ color: '#c9cdd2', metalness: 1, roughness: 0.16 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c9a043', metalness: 1, roughness: 0.28 }),
  };
}

export function gunMaterials() {
  if (!materials) materials = createMaterials();
  return materials;
}

// ------------------------------------------------------------------ builders

type Pt = [number, number];

/** Extrudes a side profile (u forward, v up) to a given thickness, centred on x = 0. */
function profile(points: Pt[], thickness: number, material: THREE.Material, bevel = 0.003, holes: Pt[][] = []) {
  const shape = new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u, v)));
  for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(([u, v]) => new THREE.Vector2(u, v))));
  const depth = Math.max(0.001, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2); // shape +X -> -Z (forward)
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

/** Cylinder along the barrel axis from u0 to u1 at height v. */
function tube(u0: number, u1: number, v: number, radius: number, material: THREE.Material, segments = 16, x = 0, radiusEnd?: number) {
  const len = Math.abs(u1 - u0);
  const geo = new THREE.CylinderGeometry(radiusEnd ?? radius, radius, len, segments, 1);
  geo.rotateX(-Math.PI / 2); // +Y -> -Z
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, v, -(u0 + u1) / 2);
  mesh.castShadow = true;
  return mesh;
}

function block(u0: number, u1: number, v0: number, v1: number, width: number, material: THREE.Material, x = 0) {
  const geo = new THREE.BoxGeometry(width, v1 - v0, u1 - u0);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, (v0 + v1) / 2, -(u0 + u1) / 2);
  mesh.castShadow = true;
  return mesh;
}

/** Picatinny rail: base plus evenly spaced teeth. */
function rail(u0: number, u1: number, v: number, material: THREE.Material, width = 0.022) {
  const g = new THREE.Group();
  g.add(block(u0, u1, v, v + 0.006, width, material));
  for (let u = u0 + 0.004; u < u1 - 0.004; u += 0.01) g.add(block(u, u + 0.005, v + 0.006, v + 0.011, width, material));
  return g;
}

function ring(u: number, v: number, radius: number, tubeR: number, material: THREE.Material) {
  const geo = new THREE.TorusGeometry(radius, tubeR, 8, 20);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(0, v, -u);
  return mesh;
}

const V = (u: number, v: number, x = 0) => new THREE.Vector3(x, v, -u);

function finish(group: THREE.Group, spec: Omit<GunSpec, 'group'>): GunSpec {
  group.traverse(o => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, ...spec };
}

function ak47(): GunSpec {
  const m = gunMaterials();
  const g = new THREE.Group();
  // Receiver with dust cover
  g.add(profile([[-0.13, -0.04], [0.30, -0.04], [0.30, 0.028], [0.20, 0.044], [-0.06, 0.05], [-0.13, 0.036]], 0.046, m.steel));
  g.add(profile([[-0.06, 0.05], [0.19, 0.045], [0.19, 0.052], [-0.04, 0.058]], 0.04, m.worn, 0.002));
  // Rear sight block and leaf
  g.add(block(0.29, 0.34, 0.02, 0.05, 0.032, m.steel));
  g.add(block(0.31, 0.335, 0.05, 0.062, 0.02, m.blued));
  // Wooden furniture
  g.add(profile([[-0.13, 0.034], [-0.13, -0.035], [-0.42, -0.095], [-0.445, -0.09], [-0.445, 0.02], [-0.40, 0.035]], 0.042, m.wood, 0.004));
  g.add(block(-0.455, -0.44, -0.095, 0.022, 0.044, m.blued));
  g.add(profile([[0.30, -0.038], [0.50, -0.032], [0.51, 0.0], [0.30, 0.012]], 0.054, m.wood, 0.005));
  g.add(profile([[0.33, 0.026], [0.50, 0.022], [0.50, 0.048], [0.33, 0.05]], 0.044, m.wood, 0.005));
  // Pistol grip (bakelite)
  g.add(profile([[-0.03, -0.04], [0.025, -0.04], [-0.005, -0.165], [-0.055, -0.158]], 0.032, m.bakelite, 0.005));
  // Trigger guard
  g.add(profile([[0.0, -0.04], [0.085, -0.04], [0.085, -0.075], [0.06, -0.075], [0.02, -0.07], [0.0, -0.062]], 0.012, m.steel, 0.001,
    [[[0.012, -0.046], [0.075, -0.046], [0.075, -0.068], [0.03, -0.064], [0.012, -0.058]]]));
  // Curved magazine
  g.add(profile([[0.105, -0.04], [0.18, -0.04], [0.2, -0.12], [0.235, -0.22], [0.165, -0.25], [0.135, -0.14], [0.11, -0.07]], 0.03, m.blued, 0.003));
  // Barrel, gas tube, front sight, muzzle brake
  g.add(tube(0.30, 0.74, 0.006, 0.011, m.blued));
  g.add(tube(0.50, 0.62, 0.037, 0.008, m.steel));
  g.add(block(0.63, 0.66, -0.01, 0.06, 0.02, m.steel));
  g.add(block(0.64, 0.65, 0.06, 0.075, 0.006, m.blued));
  g.add(tube(0.72, 0.78, 0.006, 0.0145, m.steel, 12));
  // Charging handle
  g.add(block(0.14, 0.16, 0.02, 0.032, 0.03, m.worn, 0.035));
  return finish(g, {
    muzzle: V(0.79, 0.006), rightHand: V(-0.02, -0.08), leftHand: V(0.40, -0.03), ejection: V(0.12, 0.03, 0.03),
    sightHeight: 0.066, sightBack: -0.32,
  });
}

function m4a1s(): GunSpec {
  const m = gunMaterials();
  const g = new THREE.Group();
  // Upper and lower receiver
  g.add(profile([[-0.09, 0.0], [0.17, 0.0], [0.17, 0.06], [-0.07, 0.06], [-0.09, 0.045]], 0.046, m.anodized, 0.003));
  g.add(profile([[-0.11, -0.045], [0.13, -0.045], [0.13, 0.0], [-0.11, 0.0]], 0.044, m.anodized, 0.003));
  g.add(profile([[0.05, -0.045], [0.12, -0.045], [0.115, -0.065], [0.055, -0.065]], 0.05, m.anodized, 0.003));
  g.add(rail(-0.075, 0.17, 0.06, m.anodized));
  // Quad rail handguard
  g.add(block(0.17, 0.40, -0.012, 0.055, 0.052, m.polymer));
  g.add(rail(0.17, 0.40, 0.055, m.anodized));
  for (const side of [-1, 1]) g.add(block(0.18, 0.39, 0.0, 0.04, 0.008, m.anodized, side * 0.03));
  // Barrel, front sight, suppressor
  g.add(tube(0.40, 0.48, 0.026, 0.0095, m.blued));
  g.add(profile([[0.37, 0.06], [0.39, 0.06], [0.39, 0.1], [0.38, 0.1]], 0.012, m.anodized, 0.001));
  g.add(tube(0.48, 0.70, 0.026, 0.018, m.anodized, 20));
  g.add(tube(0.695, 0.705, 0.026, 0.019, m.blued, 20));
  // Rear flip sight
  g.add(profile([[-0.06, 0.066], [-0.035, 0.066], [-0.04, 0.095], [-0.055, 0.095]], 0.016, m.anodized, 0.001));
  // Buffer tube and collapsible stock
  g.add(tube(-0.31, -0.09, 0.035, 0.0155, m.anodized));
  g.add(profile([[-0.36, -0.07], [-0.30, -0.05], [-0.20, 0.015], [-0.20, 0.055], [-0.36, 0.055]], 0.04, m.polymer, 0.004));
  g.add(block(-0.37, -0.355, -0.075, 0.058, 0.044, m.rubber));
  // Grip and trigger guard
  g.add(profile([[-0.04, -0.045], [0.005, -0.045], [-0.02, -0.16], [-0.065, -0.152]], 0.03, m.polymer, 0.005));
  g.add(block(0.0, 0.065, -0.07, -0.064, 0.012, m.anodized));
  // STANAG magazine
  g.add(profile([[0.058, -0.06], [0.112, -0.06], [0.125, -0.2], [0.07, -0.205]], 0.026, m.anodized, 0.003));
  // Charging handle and forward assist
  g.add(block(-0.1, -0.07, 0.045, 0.058, 0.03, m.anodized));
  g.add(tube(0.0, 0.03, 0.04, 0.007, m.anodized, 10, 0.028));
  return finish(g, {
    muzzle: V(0.71, 0.026), rightHand: V(-0.035, -0.085), leftHand: V(0.30, -0.012), ejection: V(0.06, 0.035, 0.03),
    sightHeight: 0.094, sightBack: 0.05,
  });
}

function awp(): GunSpec {
  const m = gunMaterials();
  const g = new THREE.Group();
  // Chassis stock with thumbhole
  g.add(profile(
    [[-0.5, -0.11], [-0.47, -0.12], [-0.3, -0.07], [-0.15, -0.06], [-0.07, -0.17], [-0.02, -0.17], [0.02, -0.05], [0.36, -0.045],
      [0.36, 0.03], [-0.1, 0.03], [-0.2, 0.06], [-0.5, 0.06]],
    0.056, m.olive, 0.006,
    [[[-0.12, -0.03], [-0.055, -0.03], [-0.085, -0.09], [-0.125, -0.085]]],
  ));
  g.add(block(-0.515, -0.5, -0.115, 0.062, 0.058, m.rubber));
  g.add(profile([[-0.42, 0.06], [-0.24, 0.06], [-0.26, 0.085], [-0.4, 0.085]], 0.04, m.olive, 0.004)); // cheek rest
  // Action and bolt
  g.add(tube(-0.1, 0.18, 0.045, 0.02, m.steel, 18));
  const bolt = tube(0, 0.06, 0, 0.0045, m.worn, 8);
  bolt.rotation.set(0, 0, -Math.PI / 2);
  bolt.position.set(0.05, 0.045, 0.02);
  g.add(bolt);
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), m.worn).translateX(0.08).translateY(0.045).translateZ(0.02));
  // Barrel and muzzle brake
  g.add(tube(0.18, 0.78, 0.045, 0.0125, m.blued, 16, 0, 0.0105));
  g.add(tube(0.76, 0.82, 0.045, 0.016, m.steel, 12));
  // Scope with rings
  g.add(tube(-0.13, 0.2, 0.115, 0.017, m.anodized, 24));
  g.add(tube(0.17, 0.25, 0.115, 0.025, m.anodized, 24, 0, 0.017));
  g.add(tube(-0.2, -0.12, 0.115, 0.021, m.anodized, 24, 0, 0.017));
  g.add(tube(0.25, 0.252, 0.115, 0.023, m.glass, 24));
  g.add(tube(-0.202, -0.2, 0.115, 0.019, m.glass, 24));
  g.add(tube(0.0, 0.03, 0.135, 0.008, m.anodized, 12));
  g.add(ring(-0.05, 0.115, 0.019, 0.004, m.anodized));
  g.add(ring(0.1, 0.115, 0.019, 0.004, m.anodized));
  g.add(block(-0.06, -0.04, 0.065, 0.1, 0.012, m.anodized));
  g.add(block(0.09, 0.11, 0.065, 0.1, 0.012, m.anodized));
  // Magazine and trigger guard
  g.add(block(0.06, 0.15, -0.09, -0.04, 0.03, m.steel));
  g.add(block(-0.005, 0.05, -0.075, -0.068, 0.012, m.steel));
  return finish(g, {
    muzzle: V(0.83, 0.045), rightHand: V(-0.09, -0.07), leftHand: V(0.24, -0.04), ejection: V(0.08, 0.05, 0.03),
    sightHeight: 0.115, sightBack: 0.2,
  });
}

function ump45(): GunSpec {
  const m = gunMaterials();
  const g = new THREE.Group();
  g.add(profile([[-0.1, -0.035], [0.27, -0.035], [0.29, 0.0], [0.29, 0.05], [0.12, 0.065], [-0.1, 0.065]], 0.052, m.polymer, 0.005));
  g.add(rail(-0.08, 0.16, 0.065, m.anodized));
  // Integrated grip with thumbhole frame
  g.add(profile([[-0.07, -0.035], [0.0, -0.035], [-0.02, -0.15], [-0.075, -0.15], [-0.07, -0.035]], 0.032, m.polymer, 0.005));
  g.add(block(0.0, 0.06, -0.07, -0.063, 0.012, m.polymer));
  // Folding skeleton stock
  g.add(profile([[-0.38, -0.08], [-0.1, 0.0], [-0.1, 0.05], [-0.36, 0.05], [-0.38, 0.03]], 0.03, m.polymer, 0.004,
    [[[-0.33, -0.04], [-0.15, 0.005], [-0.15, 0.035], [-0.33, 0.035]]]));
  // Barrel and magazine
  g.add(tube(0.29, 0.34, 0.02, 0.012, m.blued));
  g.add(profile([[0.07, -0.035], [0.13, -0.035], [0.15, -0.2], [0.095, -0.205]], 0.032, m.polymer, 0.003));
  g.add(block(-0.03, 0.0, 0.065, 0.09, 0.014, m.polymer)); // rear sight
  g.add(block(0.24, 0.26, 0.05, 0.09, 0.014, m.polymer)); // front sight
  return finish(g, {
    muzzle: V(0.35, 0.02), rightHand: V(-0.045, -0.08), leftHand: V(0.21, -0.02), ejection: V(0.1, 0.04, 0.03),
    sightHeight: 0.088, sightBack: 0.02,
  });
}

function nova(): GunSpec {
  const m = gunMaterials();
  const g = new THREE.Group();
  g.add(profile([[-0.12, -0.04], [0.1, -0.04], [0.1, 0.045], [-0.1, 0.05], [-0.12, 0.035]], 0.048, m.steel, 0.004));
  g.add(profile([[-0.12, 0.035], [-0.12, -0.04], [-0.17, -0.11], [-0.45, -0.1], [-0.47, -0.095], [-0.47, 0.035], [-0.2, 0.04]], 0.044, m.polymer, 0.005,
    [[[-0.2, -0.02], [-0.15, -0.025], [-0.17, -0.07], [-0.2, -0.07]]]));
  g.add(block(-0.48, -0.465, -0.1, 0.036, 0.046, m.rubber));
  g.add(tube(0.1, 0.72, 0.028, 0.0115, m.blued, 16));
  g.add(tube(0.1, 0.6, -0.008, 0.0135, m.steel, 16));
  g.add(tube(0.25, 0.44, -0.008, 0.024, m.polymer, 18));
  for (let u = 0.27; u < 0.43; u += 0.025) g.add(ring(u, -0.008, 0.024, 0.0025, m.polymer));
  g.add(block(0.58, 0.6, -0.02, 0.04, 0.018, m.steel));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 6), m.brass).translateY(0.044).translateZ(-0.7));
  g.add(block(-0.01, 0.06, -0.075, -0.068, 0.012, m.steel));
  return finish(g, {
    muzzle: V(0.73, 0.028), rightHand: V(-0.15, -0.065), leftHand: V(0.35, -0.03), ejection: V(0.02, 0.03, 0.03),
    sightHeight: 0.052, sightBack: 0.08,
  });
}

function pistol(kind: 'GLOCK' | 'USP' | 'DEAGLE'): GunSpec {
  const m = gunMaterials();
  const g = new THREE.Group();
  const big = kind === 'DEAGLE';
  const len = big ? 0.27 : 0.19;
  const slideH = big ? 0.038 : 0.03;
  const slideMat = big ? m.worn : m.blued;
  g.add(profile([[-0.03, 0.0], [len - 0.03, 0.0], [len - 0.03, slideH - 0.005], [len - 0.04, slideH], [-0.02, slideH], [-0.03, slideH - 0.006]],
    big ? 0.032 : 0.026, slideMat, 0.0025));
  // Slide serrations
  for (let i = 0; i < 6; i++) g.add(block(-0.02 + i * 0.007, -0.017 + i * 0.007, 0.004, slideH - 0.004, (big ? 0.033 : 0.027), m.polymer));
  // Frame, trigger guard, grip
  const frame = kind === 'DEAGLE' ? m.steel : m.polymer;
  g.add(profile([[-0.025, -0.022], [len - 0.05, -0.022], [len - 0.05, 0.0], [-0.025, 0.0]], big ? 0.03 : 0.025, frame, 0.002));
  g.add(profile([[0.005, -0.022], [0.07, -0.022], [0.07, -0.045], [0.02, -0.048]], 0.01, frame, 0.001,
    [[[0.015, -0.026], [0.062, -0.026], [0.062, -0.04], [0.022, -0.042]]]));
  g.add(profile([[-0.03, -0.022], [0.018, -0.022], [-0.005, -0.12], [-0.05, -0.115]], big ? 0.032 : 0.028, kind === 'DEAGLE' ? m.rubber : frame, 0.004));
  g.add(block(len - 0.05, len - 0.035, slideH, slideH + 0.006, 0.004, m.blued));
  g.add(block(-0.025, -0.012, slideH, slideH + 0.006, 0.016, m.blued));
  g.add(tube(len - 0.035, len - 0.025, slideH * 0.55, 0.006, m.steel, 10));
  let muzzleU = len - 0.025;
  if (kind === 'USP') {
    g.add(tube(len - 0.03, len + 0.13, slideH * 0.55, 0.016, m.anodized, 20));
    muzzleU = len + 0.13;
  }
  return finish(g, {
    muzzle: V(muzzleU + 0.005, slideH * 0.55), rightHand: V(-0.02, -0.06), leftHand: V(-0.015, -0.07, -0.025),
    ejection: V(0.06, slideH, 0.02), sightHeight: slideH + 0.006, sightBack: 0.02,
  });
}

function knife(): GunSpec {
  const m = gunMaterials();
  const g = new THREE.Group();
  g.add(profile([[0.0, -0.012], [0.12, -0.012], [0.19, 0.008], [0.15, 0.016], [0.0, 0.016]], 0.004, m.blade, 0.0012));
  g.add(block(-0.012, 0.0, -0.02, 0.025, 0.02, m.steel));
  g.add(tube(-0.12, -0.012, 0.002, 0.014, m.rubber, 12));
  for (let u = -0.11; u < -0.02; u += 0.012) g.add(ring(u, 0.002, 0.0142, 0.0018, m.rubber));
  g.add(tube(-0.13, -0.12, 0.002, 0.016, m.steel, 12));
  return finish(g, {
    muzzle: V(0.19, 0.0), rightHand: V(-0.06, 0.0), leftHand: null, ejection: V(0, 0),
    sightHeight: 0.02, sightBack: 0,
  });
}

const cache = new Map<string, GunSpec>();

/** Returns a fresh instance (shared geometry and materials) of the given weapon. */
export function buildGun(id: string | null | undefined): GunSpec {
  const key = id ?? 'GLOCK';
  let proto = cache.get(key);
  if (!proto) {
    switch (key) {
      case 'AK47': proto = ak47(); break;
      case 'M4A1S': proto = m4a1s(); break;
      case 'AWP': proto = awp(); break;
      case 'UMP45': proto = ump45(); break;
      case 'NOVA': proto = nova(); break;
      case 'KNIFE': proto = knife(); break;
      case 'USP': proto = pistol('USP'); break;
      case 'DEAGLE': proto = pistol('DEAGLE'); break;
      default: proto = pistol('GLOCK');
    }
    cache.set(key, proto);
  }
  return {
    ...proto,
    group: proto.group.clone(true),
    muzzle: proto.muzzle.clone(),
    rightHand: proto.rightHand.clone(),
    leftHand: proto.leftHand?.clone() ?? null,
    ejection: proto.ejection.clone(),
  };
}

export function isTwoHanded(id: string | null | undefined) {
  return id !== 'KNIFE' && id !== 'GLOCK' && id !== 'USP' && id !== 'DEAGLE';
}
