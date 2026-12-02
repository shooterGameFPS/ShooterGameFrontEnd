# Shooter Game — web client

Next.js 16 + React Three Fiber client for **Shooter Game**, a multiplayer browser FPS with
**Search & Destroy**, **Team Deathmatch**, **Capture the Flag** and **Deathmatch**. It needs the
game server from [`shootergame`](https://github.com/shooterGameFPS/shootergame).

## Running

**Windows, one click:** download `JOGAR.bat` to any folder (e.g. the Desktop) and double-click it. It
installs Git, Node.js and a Java JDK if missing (via winget), clones or updates both repositories,
starts the game server and this site in their own windows and opens the game in the browser.

Manually:

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. The client connects to the game server on port 8080 of the same host
(so LAN play works out of the box). Set `NEXT_PUBLIC_SERVER_URL` to point elsewhere, e.g.
`NEXT_PUBLIC_SERVER_URL=https://game.example.com`.

Create a room, add bots with **+ Bot**, pick a mode and press **Start match**.

## Deploying

Deploy on [Vercel](https://vercel.com) (framework preset Next.js, no extra settings) and set
`NEXT_PUBLIC_SERVER_URL` to the game server's address, e.g. `https://shootergame-server.onrender.com`.
The variable is read at build time, so redeploy after changing it. On the server, set
`ALLOWED_ORIGINS` to the site's address.

## Controls

| Action | Default |
| --- | --- |
| Move / jump / crouch / sprint | W A S D · Space · Left Ctrl · Left Shift |
| Shoot / aim down sights (scope on AWP) | Left / hold right mouse |
| Weapons | 1 2 3, mouse wheel, Q for last weapon |
| Reload | R |
| Plant / defuse (hold) | E |
| Drop bomb | G |
| Buy menu / loadout | B |
| Scoreboard / big map | Tab / M |
| Chat all / team | Y / U |
| Debug info | F3 |
| Menu | Esc |

In development builds (`npm run dev`) F5 also cycles a third-person and a facing camera, for testing
animations; the published game is first person only.

Movement keys can be rebound in **Settings**, together with sensitivity, FOV, volume and
crosshair colour (saved in local storage).

## Graphics

- **Village ruins** generated from the server's collision map: plastered houses with tiled gable
  roofs, chimneys, shuttered windows and doors; ruined stone walls with broken tops and timber
  beams; a crenellated town wall; cobbled streets and squares; scattered rubble.
- **PBR materials and image-based lighting** from Poly Haven (CC0): stone, plaster, brick, roof
  tiles, cobblestone and wood with normal/roughness/AO maps, an HDRI sky and soft sun shadows.
- **Props** (crates, barrels, lamps with warm lights, castle gates, rocks, foliage) as optimised glTF.
- **Animated soldiers** (Mixamo rig) with idle/walk/run blending, crouch with leg IK, arms held
  on the weapon with IK, aim pitch, team uniform colours and armbands.
- **Weapons** modelled in code at real scale with PBR steel, polymer and wood; first-person arms,
  aim-down-sights (right mouse), recoil, reload and draw animations, ejected casings.
- **Post-processing**: N8AO ambient occlusion, bloom, filmic tone mapping, grade, vignette, grain.
- **Effects**: tracers, sparks, dust and blood puffs, bullet holes, explosions, muzzle light.
- **Quality presets** (Low / Medium / High / Ultra) in Settings control resolution, shadows, AO,
  bloom, anti-aliasing and foliage.

Asset sources and licences are listed in [`public/assets/CREDITS.md`](public/assets/CREDITS.md).

## Architecture

```
app/lib/            types, net (STOMP connection), events (server event dispatch), store (zustand),
                    physics (client collision vs. server map), weapons (spread), audio (synthesized WebAudio)
app/components/menu ConnectScreen, RoomBrowser, RoomLobby, SettingsPanel
app/components/game GameView (Canvas), Village + villageGeometry, Atmosphere (HDRI/sun/fog), PostFX,
                    Players + Soldier, LocalPlayer (input/physics/shooting), ViewModel, guns, Objectives, Effects
app/components/hud  TopBar, StatusBar, Crosshair, KillFeed, CenterInfo, Minimap, Scoreboard, BuyMenu,
                    ChatBox, PauseMenu, MatchEnd, DamageIndicator
```

The map, weapon stats and rule timings come from the server's `/api/config`, so geometry and
balance live in one place. Movement is predicted locally and corrected by the server; hits are
resolved on the server from the aim directions the client sends.
