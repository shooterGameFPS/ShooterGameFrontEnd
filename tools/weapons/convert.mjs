// Converts the Tripo weapon models to the game's weapon space and writes their grip/sight points.
// Weapon space: metres, muzzle along -Z, up +Y, origin at the trigger on the bore axis.
import fs from 'fs';
import sharp from 'sharp';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, quantize, meshopt, textureCompress, transformMesh } from '@gltf-transform/functions';
import * as THREE from 'three';

// Usage: node convert.mjs <folder with the Tripo .glb files> <output folder>
// Copy the .glb files to public/assets/models/weapons and the points in specs.json to app/components/game/guns.ts.

const [inDir, outDir] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

// Measured on side renders of each model (model units, the model is 1 unit long):
// axis/sign: the length axis and the muzzle's direction on it; a = coordinate along it toward the
// muzzle, v = height. len: real length (m). o: origin (trigger a, bore v). Points: [a, v].
const W = {
  AK47: { file: 'ak47', axis: 'z', sign: 1, len: 0.88, o: [-0.10, 0.245], muzzle: [0.5, 0.248], right: [-0.16, 0.16], left: [0.2, 0.21], eject: [0.03, 0.25], sight: 0.305, rear: 0.08, stock: -0.2, tris: 26000 },
  M4A1S: { file: 'm4a1s', axis: 'x', sign: 1, len: 0.95, o: [-0.248, 0.238], muzzle: [0.5, 0.238], right: [-0.30, 0.15], left: [0.0, 0.20], eject: [-0.17, 0.22], sight: 0.322, rear: -0.298, stock: -0.36, tris: 28000 },
  AWP: { file: 'awp', axis: 'x', sign: 1, len: 1.15, o: [-0.183, 0.14], muzzle: [0.5, 0.141], right: [-0.259, 0.064], left: [0.1, 0.10], eject: [-0.144, 0.15], sight: 0.20, rear: -0.24, stock: -0.3, tris: 26000 },
  UMP45: { file: 'ump45', axis: 'x', sign: 1, len: 0.68, o: [-0.129, 0.333], muzzle: [0.5, 0.333], right: [-0.216, 0.168], left: [0.2, 0.28], eject: [-0.072, 0.31], sight: 0.418, rear: -0.203, stock: -0.295, tris: 26000 },
  NOVA: { file: 'nova', axis: 'x', sign: 1, len: 1.0, o: [-0.144, 0.15], muzzle: [0.5, 0.147], right: [-0.237, 0.057], left: [0.13, 0.10], eject: [-0.07, 0.13], sight: 0.168, rear: -0.1, stock: -0.28, tris: 22000 },
  GLOCK: { file: 'glock', axis: 'x', sign: 1, len: 0.186, o: [-0.011, 0.573], muzzle: [0.5, 0.573], right: [-0.30, 0.358], eject: [-0.16, 0.6], sight: 0.648, rear: -0.392, tris: 16000 },
  USP: { file: 'usp', axis: 'x', sign: 1, len: 0.29, o: [-0.143, 0.449], muzzle: [0.5, 0.449], right: [-0.33, 0.271], eject: [-0.18, 0.47], sight: 0.518, rear: -0.405, tris: 18000 },
  DEAGLE: { file: 'deagle', axis: 'z', sign: -1, len: 0.27, o: [-0.012, 0.644], muzzle: [0.5, 0.644], right: [-0.282, 0.35], eject: [-0.176, 0.66], sight: 0.70, rear: -0.371, tris: 16000 },
  KNIFE: { file: 'knife', axis: 'x', sign: 1, len: 0.30, o: [-0.09, 0.101], muzzle: [0.5, 0.126], right: [-0.3, 0.101], eject: [0, 0.101], sight: 0.12, rear: 0, tris: 9000 },
};

const specs = {};
for (const [id, w] of Object.entries(W)) {
  const doc = await io.read(`${inDir}/${w.file}.glb`);
  const root = doc.getRoot();
  // Drop unsupported/irrelevant extensions Tripo adds.
  for (const ext of root.listExtensionsUsed()) if (!['KHR_texture_transform'].includes(ext.extensionName)) ext.dispose();
  const mesh = root.listMeshes()[0];
  const prim = mesh.listPrimitives()[0];
  const pos = prim.getAttribute('POSITION');
  const min = pos.getMin([]), max = pos.getMax([]);
  const lat = w.axis === 'x' ? 2 : 0; // thin horizontal axis
  const latCenter = (min[lat] + max[lat]) / 2;
  const s = w.len; // model is 1 unit long
  // Rotation: muzzle direction -> -Z.
  const yaw = w.axis === 'z' ? (w.sign > 0 ? Math.PI : 0) : (w.sign > 0 ? Math.PI / 2 : -Math.PI / 2);
  // Model point of the origin.
  const o3 = new THREE.Vector3();
  if (w.axis === 'x') o3.set(w.sign * w.o[0], w.o[1], latCenter); else o3.set(latCenter, w.o[1], w.sign * w.o[0]);
  const m = new THREE.Matrix4().makeScale(s, s, s)
    .multiply(new THREE.Matrix4().makeRotationY(yaw))
    .multiply(new THREE.Matrix4().makeTranslation(-o3.x, -o3.y, -o3.z));
  const before = prim.getIndices().getCount() / 3;
  transformMesh(mesh, m.elements);
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, w.tris / before), error: 0.002 }));
  const after = prim.getIndices().getCount() / 3;
  // Point in weapon space from (a, v).
  const P = ([a, v], x = 0) => [+x.toFixed(4), +((v - w.o[1]) * s).toFixed(4), +(-(a - w.o[0]) * s).toFixed(4)];
  const right = P(w.right);
  specs[id] = {
    url: `/assets/models/weapons/${w.file}.glb`,
    muzzle: P(w.muzzle),
    rightHand: right,
    leftHand: w.left ? P(w.left) : ['GLOCK', 'USP', 'DEAGLE'].includes(id) ? [-0.025, +(right[1] - 0.01).toFixed(4), +(right[2] - 0.005).toFixed(4)] : null,
    ejection: P(w.eject, 0.02),
    sightHeight: +((w.sight - w.o[1]) * s).toFixed(4),
    sightBack: +((w.rear - w.o[0]) * -s).toFixed(4),
    stockZ: w.stock !== undefined ? +((w.stock - w.o[0]) * -s).toFixed(4) : null,
  };
  // Textures: base colour up to 2048, the rest 1024, all WebP.
  await doc.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, resize: [1024, 1024], slots: /^(normal|metallicRoughness|occlusion)/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 85, resize: [2048, 2048], slots: /^baseColor/ }),
    prune(), dedup(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  await io.write(`${outDir}/${w.file}.glb`, doc);
  console.log(id, 'tris', before, '->', after, 'bytes', fs.statSync(`${outDir}/${w.file}.glb`).size);
}
fs.writeFileSync(`${outDir}/specs.json`, JSON.stringify(specs, null, 1));
