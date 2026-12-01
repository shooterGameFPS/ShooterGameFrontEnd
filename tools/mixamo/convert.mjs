import './poly.mjs';
import fs from 'fs';
import path from 'path';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

const [charFile, rifleDir, pistolDir, outDir] = process.argv.slice(2);
const TARGET_HEIGHT = 1.78;
const load = f => { const b = fs.readFileSync(f); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); };
const exportGlb = (obj, animations) => new Promise((res, rej) => new GLTFExporter().parse(obj, r => res(Buffer.from(r)), rej, { binary: true, animations, onlyVisible: false }));

// --- clips
const clips = [];
const add = (dir, file, name) => {
  const o = load(path.join(dir, file + '.fbx'));
  const clip = o.animations[0];
  clip.name = name;
  clip.tracks = clip.tracks.filter(t => !t.name.endsWith('.scale'));
  const hp = clip.tracks.find(t => t.name === 'mixamorigHips.position');
  const v = hp.values, n = v.length / 3;
  const dx = v[(n - 1) * 3] - v[0], dz = v[(n - 1) * 3 + 2] - v[2];
  // In place: hips keep their height, horizontal travel removed.
  for (let i = 0; i < n; i++) { v[i * 3] = v[0]; v[i * 3 + 2] = v[2]; }
  clip.optimize();
  clips.push({ clip, name, dx, dz, duration: clip.duration });
  return o;
};
const R = {
  idle: 'idle', idle_aim: 'idle aiming', crouch_idle: 'idle crouching', crouch_aim: 'idle crouching aiming',
  jump_up: 'jump up', jump_loop: 'jump loop', jump_down: 'jump down',
  death_front: 'death from the front', death_back: 'death from the back', death_right: 'death from right',
  death_head: 'death from front headshot', death_crouch: 'death crouching headshot front',
};
for (const g of ['walk', 'run', 'sprint', 'walk crouching']) for (const d of ['forward', 'forward right', 'right', 'backward right', 'backward', 'backward left', 'left', 'forward left']) {
  R[`${g.replace(' ', '_')}_${d.replace(' ', '_')}`] = `${g} ${d}`;
}
let skeletonSource = null;
for (const [k, f] of Object.entries(R)) { const o = add(rifleDir, f, 'rifle_' + k); skeletonSource ??= o; }
const P = { idle: 'pistol idle', walk: 'pistol walk', walk_back: 'pistol walk backward', strafe_a: 'pistol strafe', strafe_b: 'pistol strafe (2)', run: 'pistol run', run_back: 'pistol run backward', kneel: 'pistol kneeling idle', jump: 'pistol jump' };
for (const [k, f] of Object.entries(P)) add(pistolDir, f, 'pistol_' + k);

// --- character: posed by the idle clip to measure its real height
const char = load(charFile);
let mesh = null;
char.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
const mixer = new THREE.AnimationMixer(char);
mixer.clipAction(clips.find(c => c.name === 'rifle_idle').clip).play();
mixer.update(0);
char.updateWorldMatrix(true, true);
const box = new THREE.Box3();
const v = new THREE.Vector3();
for (let i = 0; i < mesh.geometry.attributes.position.count; i += 7) box.expandByPoint(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld));
const height = box.max.y - box.min.y;
const scale = TARGET_HEIGHT / height;
console.log('posed height (units)', height.toFixed(1), 'feet y', box.min.y.toFixed(1), 'scale', scale.toFixed(5));
mixer.stopAllAction();
// Back to the bind pose for export.
char.traverse(o => { if (o.isBone && o.userData.rest) o.quaternion.copy(o.userData.rest); });
mesh.skeleton.pose();
mesh.material = new THREE.MeshStandardMaterial({ name: 'body', roughness: 0.8, metalness: 0.05 });
const root = new THREE.Group();
root.name = 'character';
root.add(char);
root.rotation.y = Math.PI; // Mixamo faces +Z; the game's characters face -Z.
root.scale.setScalar(scale);
fs.writeFileSync(path.join(outDir, 'char.raw.glb'), await exportGlb(root, []));

// --- animations on a bare skeleton (bones are matched by name at runtime)
const skel = new THREE.Group();
skel.name = 'skeleton';
skeletonSource.traverse(o => { if (o.isMesh) o.visible = false; });
skel.add(skeletonSource);
fs.writeFileSync(path.join(outDir, 'anims.raw.glb'), await exportGlb(skel, clips.map(c => c.clip)));

// Natural travel speed (m/s) and direction of each clip, for playback rate matching.
const meta = {};
for (const c of clips) {
  const dist = Math.hypot(c.dx, c.dz) * scale;
  meta[c.name] = { duration: +c.duration.toFixed(3), speed: +(dist / c.duration).toFixed(3), dir: +(Math.atan2(c.dx, c.dz) * 180 / Math.PI).toFixed(0) };
}
fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify({ scale, height, clips: meta }, null, 1));
console.log('clips', clips.length);
