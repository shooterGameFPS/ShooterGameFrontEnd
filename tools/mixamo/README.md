# Mixamo character pipeline

Turns a character rigged in [Mixamo](https://www.mixamo.com) plus the Mixamo animation packs into the
two files the game loads: `public/assets/models/char_<skin>_mx.glb` and
`public/assets/models/anims_mixamo.glb` (shared by every Mixamo character).

## Inputs

- The character downloaded from Mixamo: FBX Binary, T-pose, with skin.
- The packs "Rifle 8-Way Locomotion Pack" and "Pistol Handgun Locomotion Pack" (FBX, 30 fps),
  each extracted into its own folder.
- The textures exported with the model (the `.fbm` folder of the Tripo "Mixamo" FBX export).

## Run

The scripts need three.js and glTF-Transform; install them in a scratch folder, not in the app:

```bash
npm i three@0.181.0 @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp
```

```bash
node convert.mjs character.fbx rifle-pack/ pistol-pack/ out/
```

```bash
node finish.mjs out/ textures/ out/char_<skin>_mx.glb out/anims_mixamo.glb
```

`convert.mjs` removes the clips' root motion (they play in place), scales the character to 1.78 m,
turns it to face -Z and writes `out/meta.json` with each clip's natural speed (used in
`app/components/game/mixamo.ts`). `finish.mjs` welds and simplifies the mesh, flips and attaches the
textures (FBX UVs start bottom-left) as WebP, and compresses everything with meshopt.

Then add the skin to `MIXAMO_URLS` in `app/components/game/mixamo.ts`.
