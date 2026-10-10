import './styles.css';
import { Game } from './core/Game.js';

async function boot() {
  const stage = document.getElementById('stage');
  const canvas = document.getElementById('game');
  try {
    // Sprites bake text (coin symbol), so make sure Inter is ready first.
    await Promise.race([
      Promise.all([document.fonts.load('800 14px "Inter Variable"'), document.fonts.load('800 14px Inter')]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    /* fall back to the system font */
  }
  const game = new Game(canvas, stage);
  game.start();
  if (import.meta.env.DEV) window.__game = game;
  if (import.meta.hot) import.meta.hot.dispose(() => game.destroy());
}

boot();
