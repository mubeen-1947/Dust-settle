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

## Web app, Android and iOS

One codebase, three targets. Everything is built from `dist/` (`npm run build`).

### Web app (PC / laptop / phone browser)
- `npm run build`, then host the `dist/` folder on any static host (Netlify, Vercel, GitHub Pages, your own server, ...). It must be served over **HTTPS** for installing / offline use.
- It is a PWA: Chrome/Edge show an install icon in the address bar (or Settings > **Install App** inside the game), Android Chrome offers "Add to Home screen", and on iOS Safari use Share > **Add to Home Screen**. After the first visit it also works offline.
- Quick local check: `npm run build && npm run preview`.

### Android app (APK / Play Store)
Capacitor project is in `android/`. You need [Android Studio](https://developer.android.com/studio) (it brings the JDK + SDK).
1. `npm run android` - builds the web app, syncs it into the project and opens Android Studio.
2. In Android Studio: press Run to test on a device/emulator, or **Build > Generate Signed Bundle / APK** to make the release `.aab` / `.apk` for the Play Store.
- Package name: `com.novarift.game` (change `appId` in `capacitor.config.json` *before* your first store upload).
- The app is locked to portrait, full-screen and keeps the screen on.

### iOS app (App Store)
Capacitor project is in `ios/`. iOS builds require a **Mac with Xcode** and an Apple Developer account.
1. On the Mac: `npm install`, then `npm run ios` (builds, syncs and opens Xcode).
2. In Xcode set your **Team** under Signing & Capabilities, then Run on a device or **Product > Archive** to upload to App Store Connect.

### After changing the game
Run `npm run cap:sync` to copy the new build into both native projects. Icons/splash screens are generated from code: `npm run icons` then `npx capacitor-assets generate --android --ios`.

### Tests
`npm test` (gameplay), `node tests/pwa.mjs` (installable/offline build; run `npm run build` first).
