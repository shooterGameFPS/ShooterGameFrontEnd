# Weapon model pipeline

The weapons are models generated in [Tripo](https://www.tripo3d.ai) (GLB, 2k textures), converted to the
game's weapon space: metres, muzzle along -Z, up +Y, origin at the trigger on the bore axis.

`convert.mjs` holds, per weapon, the points measured on a side render of the source model (each source
is 1 unit long): the length axis and muzzle direction, the real length, the origin (trigger, bore
height), the grip, the support hand, the muzzle, the ejection port, the sight line, the rear sight and
where the stock starts. It rotates, scales and recentres each mesh, simplifies it, converts textures
to WebP and compresses with meshopt, and writes `specs.json` with the points in weapon space.

```bash
npm i three@0.181.0 @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp
```

```bash
node convert.mjs in/ out/
```

Then copy `out/*.glb` to `public/assets/models/weapons/` and the points from `out/specs.json` to
`MODELS` in `app/components/game/guns.ts`.
