# Outpost — web client

Next.js 16 + React Three Fiber client for **Outpost**, a multiplayer browser FPS with
**Search & Destroy**, **Team Deathmatch**, **Capture the Flag** and **Deathmatch**. It needs the
game server from [`shootergame`](https://github.com/shooterGameFPS/shootergame).

## Running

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

## Controls

| Action | Default |
| --- | --- |
| Move / jump / crouch / sprint | W A S D · Space · Left Ctrl · Left Shift |
| Shoot / scope (AWP) | Left / right mouse |
| Weapons | 1 2 3, mouse wheel, Q for last weapon |
| Reload | R |
| Plant / defuse (hold) | E |
| Drop bomb | G |
| Buy menu / loadout | B |
| Scoreboard / big map | Tab / M |
| Chat all / team | Y / U |
| Third person / debug | F5 / F3 |
| Menu | Esc |

Movement keys can be rebound in **Settings**, together with sensitivity, FOV, volume and
crosshair colour (saved in local storage).

## Architecture

```
app/lib/            types, net (STOMP connection), events (server event dispatch), store (zustand),
                    physics (client collision vs. server map), weapons (spread), audio (synthesized WebAudio)
app/components/menu ConnectScreen, RoomBrowser, RoomLobby, SettingsPanel
app/components/game GameView (Canvas), World, Players + PlayerModel, LocalPlayer (input/physics/shooting),
                    ViewModel (separate first-person pass), GunMesh, Objectives, Effects
app/components/hud  TopBar, StatusBar, Crosshair, KillFeed, CenterInfo, Minimap, Scoreboard, BuyMenu,
                    ChatBox, PauseMenu, MatchEnd, DamageIndicator
```

The map, weapon stats and rule timings come from the server's `/api/config`, so geometry and
balance live in one place. Movement is predicted locally and corrected by the server; hits are
resolved on the server from the aim directions the client sends.
