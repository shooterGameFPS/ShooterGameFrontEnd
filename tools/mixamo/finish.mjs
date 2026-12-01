import fs from 'fs';
import sharp from 'sharp';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, prune, dedup, quantize, meshopt, resample, textureCompress } from '@gltf-transform/functions';

const [dir, texDir, outChar, outAnims] = process.argv.slice(2);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const tex = n => fs.readdirSync(texDir).find(f => f.includes(n));

// Character
const doc = await io.read(`${dir}/char.raw.glb`);
const before = doc.getRoot().listMeshes()[0].listPrimitives()[0].getIndices()?.getCount() ?? doc.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION').getCount();
await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.55, error: 0.0008 }));
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
console.log('triangles', before / 3, '->', prim.getIndices().getCount() / 3, 'verts', prim.getAttribute('POSITION').getCount());
const mat = prim.getMaterial();
// FBX textures use a bottom-left UV origin; glTF's is top-left.
const png = async (file, size) => sharp(`${texDir}/${file}`).flip().resize(size, size).png().toBuffer();
const base = doc.createTexture('baseColor').setImage(await png(tex('BaseColor'), 2048)).setMimeType('image/png');
const normal = doc.createTexture('normal').setImage(await png(tex('Normal'), 1024)).setMimeType('image/png');
// glTF metallicRoughness: G = roughness, B = metallic.
const rough = await sharp(`${texDir}/${tex('roughness')}`).flip().resize(1024, 1024).extractChannel(0).raw().toBuffer();
const metal = await sharp(`${texDir}/${tex('metallic')}`).flip().resize(1024, 1024).extractChannel(0).raw().toBuffer();
const mr = Buffer.alloc(1024 * 1024 * 3);
for (let i = 0; i < 1024 * 1024; i++) { mr[i * 3] = 255; mr[i * 3 + 1] = rough[i]; mr[i * 3 + 2] = metal[i]; }
const mrTex = doc.createTexture('metalRough').setImage(await sharp(mr, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toBuffer()).setMimeType('image/png');
mat.setBaseColorTexture(base).setNormalTexture(normal).setMetallicRoughnessTexture(mrTex).setMetallicFactor(1).setRoughnessFactor(1).setBaseColorFactor([1, 1, 1, 1]);
await doc.transform(prune(), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82 }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(outChar, doc);

// Animations: skeleton only, keyframes resampled and compressed.
const adoc = await io.read(`${dir}/anims.raw.glb`);
await adoc.transform(resample(), prune({ keepLeaves: true }), dedup(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(outAnims, adoc);
console.log('char', fs.statSync(outChar).size, 'anims', fs.statSync(outAnims).size);
