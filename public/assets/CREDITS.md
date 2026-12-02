# Asset credits

| Asset | Source | License |
| --- | --- | --- |
| PBR textures (`textures/*`): old_stone_wall, rough_plaster_broken, castle_wall_varriation, cobblestone_floor_04, worn_mossy_plasterwall, cobblestone_floor_08, clay_roof_tiles_02, weathered_planks, medieval_blocks_02 | [Poly Haven](https://polyhaven.com) | CC0 |
| HDRI sky (`hdri/*`): castel_st_angelo_roof | [Poly Haven](https://polyhaven.com) | CC0 |
| Props (`models/*` except soldier): wooden crates, barrels, wine barrel, military crate, ammo box, street lamp, lantern, castle door, mossy rocks, shrub, fern, tree stump, bucket, bench, fire pit, picnic table | [Poly Haven](https://polyhaven.com) | CC0 |
| `models/char_atacante.glb`, `models/char_defensor.glb`, `models/char_neutro.glb` | Provided by the project owner | Project owner |
| `models/char_atacante_mx.glb`, `models/char_defensor_mx.glb`, `models/char_neutro_mx.glb` | Provided by the project owner (Tripo), rigged with Adobe Mixamo | Project owner |
| `models/anims_mixamo.glb` | Adobe Mixamo animation packs (Rifle 8-Way Locomotion, Pistol Handgun Locomotion), converted to glTF | Adobe Mixamo, free for use in projects |
| `models/soldier.glb` (skeleton and animations reused for the characters above) | three.js examples (`examples/models/gltf/Soldier.glb`), character and animations from Adobe Mixamo | Mixamo royalty-free use in games |

Textures were re-encoded to WebP and models optimized with glTF-Transform (meshopt, WebP, 1024px).

The three characters are static meshes; at load time they are auto-rigged onto the Mixamo skeleton of `soldier.glb` (skin weights transferred from the nearest posed vertices) so they share its idle, walk and run animations.
