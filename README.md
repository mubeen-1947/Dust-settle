# Nova Rift

A real-time **3D** space shooter for mobile and desktop, built with vanilla JS (ES modules), Three.js (WebGL) and Vite. All models, textures and sounds are generated in code, so there are no external assets.

## Run

```bash
npm install
npm run dev      # dev server
npm run build    # production build in dist/
npm test         # headless-Chrome smoke test (needs Chrome or Edge installed)
```

## Controls

| Input | Action |
| --- | --- |
| Arrow keys (or WASD) | Fly: Up = forward, Down = back, Left / Right |
| Hold SPACE | Fire (release to stop) |
| P / Esc | Pause |
| Touch (phone / tablet) | Touch and hold = fire, lift your finger = stop, drag = fly the ship |

The mouse cursor does **not** steer or fire the ship; it only operates the menus.

## Architecture

```
src/
  config.js            tuning constants (resolution 360x640, enemy defs, power-ups)
  main.js              entry point
  core/                Game (state machine + loop), Storage (validated localStorage), Pool, math
  systems/             World (rules), LevelManager (waves), Formations, BossAI, Collision (spatial grid), Effects
  entities/            plain data classes: Player, Enemy, Projectile, Pickup, Particle
  render/              Renderer (3D scene + 2D HUD overlay), Hud, Themes (stage data), Sprites (HUD icons)
  render/three/        Scene3D (camera, lights, bloom, sky/planets/asteroids), models (procedural ships, bosses),
                       EntityViews (game state -> instanced meshes/particles), textures
  input/               InputController (mouse, touch, keyboard)
  audio/               AudioManager (synth SFX + generative music)
  ui/                  UI (DOM menus built with textContent only)
```

- Game logic (`systems/`) never touches the DOM or canvas; rendering never mutates state.
- Gameplay runs in a fixed logical 2D space that is mapped onto a 3D scene (chase camera behind the ship). The simulation uses fixed sub-steps, so it is frame-rate independent.
- A WebGL canvas draws the scene and a 2D canvas overlays the HUD / HP numbers. Settings > High Quality Graphics toggles bloom and resolution (off by default on phones).
- Bullets, enemies, pickups and particles are pooled and drawn with InstancedMesh / a single Points draw call; enemy hit-testing uses a spatial hash.
- Listeners use an `AbortController` and are removed in `Game.destroy()`.

## Gameplay

- 10,000 levels. Every level has 5 waves: waves 1-4 are formations (the next starts only when the previous is wiped out, with a "WAVE n/5" banner) and wave 5 is a boss, announced by a full-screen WARNING. Every 5th level has the big Dreadnought; other levels have the smaller Warden. Bosses have 3 attack phases. Enemy HP ramps linearly to level 40 and then with sqrt (the ship's damage scales with it), while bullet/fire speed is capped at level 40 so it stays dodgeable. Reaching level 10,000 shows the Victory screen. The menu offers "Continue" from your best 5-level checkpoint. New formations unlock as levels rise (line, circle, arc, V, wave, spiral, random, boss ring).
- Weapon level (shown bottom-left) rises as you progress.
- Realistic 3D look: metal hulls with plating, glowing engines, a fire plume behind your fighter, asteroid fields, planets/suns per stage, and huge capital-ship bosses.
- Power-ups: Rapid Fire, Double Shot, Shield, Health, Coin Multiplier, Damage Boost.
- Combo multiplier for chained kills; coins magnetise toward the ship.
- Saved locally (non-sensitive): high score, best level, total coins, settings.

## Stages, planes & the Hangar

- **Stages:** every level has its own scenery (12 themes that repeat: Deep Space, Crimson Nebula, Emerald Rift, Solar Flare, Frozen Void ...), with a cross-fade and the stage name on the level banner.
- **Planes:** 11 fighters - Falcon is free, the other 10 (Viper, Titan, Phantom, Nova, Aegis, Magnus, Striker, Comet, Eclipse, Omega) are unlocked with banked coins. Each has a trait (rapid fire, extra HP, piercing shots, extra bullet stream, level-start shield, coin magnet, big damage, crits...).
- **Upgrades:** each owned plane has 4 upgrades (Damage, Fire Rate, Hull, Magnet), 10 levels each, bought with coins.
- **Hangar:** open it from the main menu or from Settings > "Hangar - Planes & Upgrades". Coins from each run are banked when the run ends.
