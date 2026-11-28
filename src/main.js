import './styles.css';
import { Game } from './core/Game.js';

async function boot() {
  const stage = document.getElementById('stage');
  const hud = document.getElementById('game');
  const gl = document.getElementById('gl');
  try {
    // Sprites bake text (coin symbol), so make sure Inter is ready first.
    await Promise.race([
      Promise.all([document.fonts.load('800 14px "Inter Variable"'), document.fonts.load('800 14px Inter')]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    /* fall back to the system font */
  }
  const game = new Game(gl, hud, stage);
  game.start();
  if (import.meta.env.DEV) {
    window.__game = game;
    if (window.__noRender) game.renderEnabled = false;
  }
  if (import.meta.hot) import.meta.hot.dispose(() => game.destroy());

  // Installable web app: offer the browser's install prompt from Settings.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    game.setInstallPrompt(e);
  });
  window.addEventListener('appinstalled', () => game.setInstallPrompt(null));

  // Offline support (web builds only; the native apps already bundle every file).
  if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const register = () => navigator.serviceWorker.register('./sw.js').catch(() => {});
    // boot() is async, so the page may already be loaded
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }
}

boot();
