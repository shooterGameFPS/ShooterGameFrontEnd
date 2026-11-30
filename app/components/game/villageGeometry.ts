import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Box, GameMap } from '../../lib/types';
import type { PbrKey } from './materials';

/**
 * Turns the gameplay collision boxes of the map into a dressed village: ruined stone walls,
 * plastered houses with tiled roofs, a crenellated town wall and cobbled streets.
 *
 * Everything that changes the walkable volume matches the server boxes exactly; extra detail
 * either sits above head height or protrudes a few centimetres at most.
 */

export type SurfaceKey = PbrKey | 'glass' | 'iron' | 'shadow';

/** Metres per texture repeat for each surface. */
const TILE: Record<SurfaceKey, number> = {
  stoneWall: 2.6, plaster: 3.2, plasterMossy: 3.0, townWall: 3.2, plinth: 1.6, roof: 2.2, wood: 1.6,
  street: 3.0, square: 2.4, glass: 1, iron: 1, shadow: 1,
};

/** Deterministic pseudo-random numbers so every client builds the same village. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

class Builder {
  parts = new Map<SurfaceKey, THREE.BufferGeometry[]>();

  add(key: SurfaceKey, geo: THREE.BufferGeometry) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
    }
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    const list = this.parts.get(key) ?? [];
    list.push(g);
    this.parts.set(key, list);
  }

  /** Box with world-scale UVs (offset by position so neighbours don't repeat identically). */
  box(key: SurfaceKey, w: number, h: number, d: number, cx: number, cy: number, cz: number, rotY = 0, rotX = 0, rotZ = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const tile = TILE[key];
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    const offU = (cx + cz) / tile;
    const offV = cy / tile;
    for (let face = 0; face < 6; face++) {
      for (let i = 0; i < 4; i++) {
        const idx = face * 4 + i;
        uv.setXY(idx, uv.getX(idx) * dims[face][0] / tile + offU, uv.getY(idx) * dims[face][1] / tile + offV);
      }
    }
    if (rotX) g.rotateX(rotX);
    if (rotZ) g.rotateZ(rotZ);
    if (rotY) g.rotateY(rotY);
    g.translate(cx, cy, cz);
    this.add(key, g);
  }

  /** Vertical triangle (gable end) in the plane given by `alongX`. */
  gable(key: SurfaceKey, width: number, height: number, thickness: number, cx: number, baseY: number, cz: number, alongX: boolean) {
    const shape = new THREE.Shape([
      new THREE.Vector2(-width / 2, 0), new THREE.Vector2(width / 2, 0), new THREE.Vector2(0, height),
    ]);
    const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    g.translate(0, 0, -thickness / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE[key], uv.getY(i) / TILE[key]);
    if (!alongX) g.rotateY(Math.PI / 2);
    g.translate(cx, baseY, cz);
    this.add(key, g);
  }

  merged(): Map<SurfaceKey, THREE.BufferGeometry> {
    const out = new Map<SurfaceKey, THREE.BufferGeometry>();
    this.parts.forEach((list, key) => {
      const merged = mergeGeometries(list, false);
      if (merged) {
        merged.computeBoundingSphere();
        out.set(key, merged);
      }
    });
    return out;
  }
}

const isTownWall = (b: Box) => b.maxY >= 12;
const isHouse = (b: Box) => b.material === 'WALL' && !isTownWall(b) && Math.min(b.maxX - b.minX, b.maxZ - b.minZ) >= 2.5;

function townWall(B: Builder, b: Box, rand: () => number) {
  const w = b.maxX - b.minX, d = b.maxZ - b.minZ, h = b.maxY;
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  B.box('townWall', w, h, d, cx, h / 2, cz);
  // Stone plinth facing the playfield
  B.box('plinth', w + 0.08, 1.3, d + 0.08, cx, 0.65, cz);
  // Cornice and crenellations
  B.box('plinth', w + 0.3, 0.35, d + 0.3, cx, h + 0.17, cz);
  const alongX = w > d;
  const len = alongX ? w : d;
  for (let s = -len / 2 + 1; s < len / 2 - 0.5; s += 2.2) {
    const mh = 1.1 + rand() * 0.35;
    if (alongX) B.box('townWall', 1.2, mh, d + 0.2, cx + s, h + 0.35 + mh / 2, cz);
    else B.box('townWall', w + 0.2, mh, 1.2, cx, h + 0.35 + mh / 2, cz + s);
  }
}

function addWindow(B: Builder, faceX: boolean, along: number, fixed: number, outward: number, y0: number, y1: number, width: number, rand: () => number) {
  // faceX: the face is perpendicular to X (window lies in the YZ plane)
  const h = y1 - y0;
  const cy = (y0 + y1) / 2;
  const depth = 0.04;
  const place = (key: SurfaceKey, w: number, hh: number, dd: number, a: number, y: number, out: number) => {
    if (faceX) B.box(key, dd, hh, w, fixed + outward * out, y, along + a);
    else B.box(key, w, hh, dd, along + a, y, fixed + outward * out);
  };
  place('shadow', width, h, 0.02, 0, cy, 0.012);
  place('glass', width - 0.12, h - 0.12, 0.02, 0, cy, 0.02);
  place('plinth', width + 0.3, 0.14, 0.18, 0, y0 - 0.07, 0.06); // sill
  place('plinth', width + 0.24, 0.18, 0.08, 0, y1 + 0.09, depth); // lintel
  place('wood', 0.06, h - 0.1, 0.03, 0, cy, 0.04); // mullion
  // Shutters, some hanging open, some missing
  const r = rand();
  if (r < 0.75) place('wood', width / 2, h, 0.04, -width * 0.78, cy, 0.05);
  if (r < 0.45) place('wood', width / 2, h, 0.04, width * 0.78, cy, 0.05);
}

function house(B: Builder, b: Box, rand: () => number) {
  const w = b.maxX - b.minX, d = b.maxZ - b.minZ, h = b.maxY;
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const plaster: SurfaceKey = rand() < 0.5 ? 'plaster' : 'plasterMossy';
  B.box(plaster, w, h, d, cx, h / 2, cz);
  B.box('plinth', w + 0.08, 0.95, d + 0.08, cx, 0.475, cz);
  // Corner quoins
  for (const [qx, qz] of [[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ]]) {
    for (let y = 1.0, i = 0; y < h - 0.3; y += 0.55, i++) {
      const big = i % 2 === 0;
      B.box('plinth', big ? 0.7 : 0.45, 0.5, big ? 0.45 : 0.7, qx + (qx > cx ? -1 : 1) * (big ? 0.3 : 0.18), y + 0.25, qz + (qz > cz ? -1 : 1) * (big ? 0.18 : 0.3));
    }
  }
  // String course between floors
  B.box('plinth', w + 0.1, 0.18, d + 0.1, cx, 4.6, cz);
  // Windows on every face
  const faces: [boolean, number, number, number][] = [
    [false, cx, b.minZ, -1], [false, cx, b.maxZ, 1], [true, cz, b.minX, -1], [true, cz, b.maxX, 1],
  ];
  for (const [faceX, center, fixed, out] of faces) {
    const len = faceX ? d : w;
    const count = Math.max(1, Math.floor((len - 1.5) / 2.8));
    const spacing = len / (count + 1);
    for (let i = 1; i <= count; i++) {
      const a = -len / 2 + spacing * i;
      addWindow(B, faceX, center + a, fixed, out, 5.3, 6.8, 0.95, rand);
      if (rand() < 0.6) addWindow(B, faceX, center + a, fixed, out, 2.2, 3.6, 0.95, rand);
    }
  }
  // Door with stone frame on the longest face
  const doorOnX = d > w;
  const doorFixed = doorOnX ? b.maxX : b.maxZ;
  if (doorOnX) {
    B.box('wood', 0.06, 2.3, 1.3, doorFixed + 0.03, 1.15, cz);
    B.box('plinth', 0.12, 2.6, 0.22, doorFixed + 0.05, 1.3, cz - 0.76);
    B.box('plinth', 0.12, 2.6, 0.22, doorFixed + 0.05, 1.3, cz + 0.76);
    B.box('plinth', 0.14, 0.3, 1.8, doorFixed + 0.06, 2.45, cz);
  } else {
    B.box('wood', 1.3, 2.3, 0.06, cx, 1.15, doorFixed + 0.03);
    B.box('plinth', 0.22, 2.6, 0.12, cx - 0.76, 1.3, doorFixed + 0.05);
    B.box('plinth', 0.22, 2.6, 0.12, cx + 0.76, 1.3, doorFixed + 0.05);
    B.box('plinth', 1.8, 0.3, 0.14, cx, 2.45, doorFixed + 0.06);
  }
  // Gabled roof along the longer axis, with overhang, ridge beam and chimney
  const alongX = w >= d;
  const span = alongX ? d : w;
  const length = (alongX ? w : d) + 0.8;
  const rise = span * 0.42;
  const slope = Math.atan2(rise, span / 2);
  const slab = Math.hypot(span / 2 + 0.45, rise + 0.3);
  for (const side of [-1, 1]) {
    const off = side * (span / 4);
    if (alongX) B.box('roof', length, 0.16, slab, cx, h + rise / 2, cz + off, 0, side * slope);
    else B.box('roof', slab, 0.16, length, cx + off, h + rise / 2, cz, 0, 0, -side * slope);
  }
  if (alongX) {
    B.box('wood', length, 0.22, 0.22, cx, h + rise + 0.02, cz);
    B.gable(plaster, span, rise, 0.4, b.minX + 0.2, h, cz, false);
    B.gable(plaster, span, rise, 0.4, b.maxX - 0.2, h, cz, false);
  } else {
    B.box('wood', 0.22, 0.22, length, cx, h + rise + 0.02, cz);
    B.gable(plaster, span, rise, 0.4, cx, h, b.minZ + 0.2, true);
    B.gable(plaster, span, rise, 0.4, cx, h, b.maxZ - 0.2, true);
  }
  const chX = alongX ? cx + w * 0.25 : cx + span * 0.18;
  const chZ = alongX ? cz + span * 0.18 : cz + d * 0.25;
  B.box('plinth', 0.8, rise + 1.6, 0.8, chX, h + (rise + 1.6) / 2 + 0.3, chZ);
  B.box('plinth', 0.95, 0.15, 0.95, chX, h + rise + 2.2, chZ);
}

function ruinedWall(B: Builder, b: Box, rand: () => number) {
  const w = b.maxX - b.minX, d = b.maxZ - b.minZ, h = b.maxY;
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const alongX = w >= d;
  const len = alongX ? w : d;
  const thick = alongX ? d : w;
  B.box('stoneWall', w, h, d, cx, h / 2, cz);
  B.box('plinth', w + (alongX ? 0.02 : 0.08), 0.8, d + (alongX ? 0.08 : 0.02), cx, 0.4, cz);
  // Jagged, broken top above head height
  let s = -len / 2;
  while (s < len / 2 - 0.2) {
    const seg = Math.min(len / 2 - s, 0.6 + rand() * 1.6);
    const extra = rand() < 0.25 ? 0 : 0.25 + rand() * 1.4;
    if (extra > 0) {
      const mid = s + seg / 2;
      if (alongX) B.box('stoneWall', seg, extra, thick, cx + mid, h + extra / 2, cz);
      else B.box('stoneWall', thick, extra, seg, cx, h + extra / 2, cz + mid);
    }
    s += seg;
  }
  // Remains of timber floor beams on long walls
  if (len > 6) {
    for (const y of [3.4, 6.2]) {
      if (rand() < 0.55) {
        if (alongX) B.box('wood', len - 0.4, 0.22, thick + 0.1, cx, y, cz);
        else B.box('wood', thick + 0.1, 0.22, len - 0.4, cx, y, cz);
      }
    }
    // Bricked-up windows on both faces
    const count = Math.floor(len / 4.5);
    for (let i = 1; i <= count; i++) {
      const a = -len / 2 + (len / (count + 1)) * i;
      for (const out of [-1, 1]) {
        if (rand() < 0.55) {
          const fixed = alongX ? cz + out * thick / 2 : cx + out * thick / 2;
          addWindow(B, !alongX, (alongX ? cx : cz) + a, fixed, out, 4.4, 5.9, 0.9, rand);
        }
      }
    }
  }
}

export interface Rock { x: number; y: number; z: number; s: number; r: number }

export interface VillageBuild {
  geometries: Map<SurfaceKey, THREE.BufferGeometry>;
  rubble: Rock[];
  crates: Box[];
  props: { box: Box; model: string; yaw: number }[];
}

export function buildVillage(map: GameMap): VillageBuild {
  const B = new Builder();
  const rand = rng(1337);
  const rubble: Rock[] = [];
  const crates: Box[] = [];
  const props: VillageBuild['props'] = [];

  for (const b of map.boxes) {
    if (b.material === 'CRATE') {
      crates.push(b);
    } else if (b.material.startsWith('PROP:')) {
      const [, model, yaw] = b.material.split(':');
      props.push({ box: b, model, yaw: (Number(yaw) || 0) * Math.PI / 180 });
    } else if (isTownWall(b)) {
      townWall(B, b, rand);
    } else if (isHouse(b)) {
      house(B, b, rand);
    } else {
      ruinedWall(B, b, rand);
      // Fallen stones along the base of ruined walls
      const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
      const count = Math.floor((w + d) * 0.9);
      for (let i = 0; i < count; i++) {
        const alongX = w >= d;
        const t = rand();
        const side = rand() < 0.5 ? -1 : 1;
        const x = alongX ? b.minX + t * w : (side < 0 ? b.minX : b.maxX) + side * (0.05 + rand() * 0.18);
        const z = alongX ? (side < 0 ? b.minZ : b.maxZ) + side * (0.05 + rand() * 0.18) : b.minZ + t * d;
        rubble.push({ x, y: 0, z, s: 0.06 + rand() * 0.13, r: rand() * Math.PI * 2 });
      }
    }
  }

  // Streets and squares
  const size = map.size + 6;
  const floor = new THREE.PlaneGeometry(size, size, 1, 1);
  floor.rotateX(-Math.PI / 2);
  const fuv = floor.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * size / TILE.street, fuv.getY(i) * size / TILE.street);
  B.add('street', floor);
  for (const z of [25.5, -25.5]) {
    const sq = new THREE.PlaneGeometry(11.8, 8, 1, 1);
    sq.rotateX(-Math.PI / 2);
    const uv = sq.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 11.8 / TILE.square, uv.getY(i) * 8 / TILE.square);
    sq.translate(0, 0.006, z);
    B.add('square', sq);
  }

  return { geometries: B.merged(), rubble, crates, props };
}
