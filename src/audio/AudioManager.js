/**
 * Fully synthesized audio (WebAudio) - no asset files. The AudioContext is
 * created lazily on the first user gesture to satisfy autoplay policies.
 */
const MIN_GAP = { shoot: 0.06, hit: 0.045, bossHit: 0.07, explode: 0.05, coin: 0.04, bossAttack: 0.12 };

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Am - F - C - G, one bar each (MIDI roots)
const CHORDS = [
  { bass: 45, arp: [57, 60, 64, 67] },
  { bass: 41, arp: [53, 57, 60, 65] },
  { bass: 48, arp: [60, 64, 67, 72] },
  { bass: 43, arp: [55, 59, 62, 67] },
];

export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.noise = null;
    this.last = {};
    this.musicOn = false;
    this.intense = false;
    this.timer = null;
    this.step = 0;
    this.nextTime = 0;
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      this.ctx = ctx;
      const comp = ctx.createDynamicsCompressor();
      this.master = ctx.createGain();
      this.master.gain.value = 0.8;
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.settings.sfx ? 0.55 : 0;
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.settings.music ? 0.32 : 0;
      this.sfxBus.connect(this.master);
      this.musicBus.connect(this.master);
      this.master.connect(comp);
      comp.connect(ctx.destination);
      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setSfx(on) {
    this.settings.sfx = on;
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.02);
  }

  setMusic(on) {
    this.settings.music = on;
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.05);
  }

  // ------------------------------------------------------------ primitives
  tone(freq, endFreq, dur, type, vol, delay = 0, bus = this.sfxBus) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.01, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noiseBurst(dur, f0, f1, vol, type = 'lowpass', delay = 0) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  // ------------------------------------------------------------ sfx
  play(name, opts = {}) {
    if (!this.ctx || !this.settings.sfx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const gap = MIN_GAP[name];
    if (gap && now - (this.last[name] || 0) < gap) return;
    this.last[name] = now;

    switch (name) {
      case 'shoot':
        this.tone(980, 380, 0.07, 'square', 0.05);
        break;
      case 'hit':
        this.noiseBurst(0.05, 5000, 2000, 0.16, 'bandpass');
        this.tone(320, 200, 0.04, 'triangle', 0.1);
        break;
      case 'bossHit':
        this.noiseBurst(0.08, 2500, 700, 0.2, 'bandpass');
        this.tone(140, 90, 0.08, 'sawtooth', 0.14);
        break;
      case 'explode': {
        const big = opts.big || 1;
        this.noiseBurst(0.35 + 0.18 * big, 2200 + big * 500, 90, 0.5 + 0.15 * big);
        this.tone(130 + 20 * big, 38, 0.3 + 0.12 * big, 'sine', 0.35);
        break;
      }
      case 'coin': {
        const p = opts.pitch || 0;
        const f = 988 * Math.pow(2, p / 12);
        this.tone(f, f, 0.07, 'square', 0.07);
        this.tone(f * 1.5, f * 1.5, 0.16, 'square', 0.07, 0.06);
        break;
      }
      case 'powerup':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f * 1.01, 0.14, 'triangle', 0.16, i * 0.065));
        break;
      case 'wave':
        [440, 587, 740].forEach((f, i) => this.tone(f, f * 1.02, 0.12, 'square', 0.09, i * 0.07));
        break;
      case 'bossWarning':
        for (let i = 0; i < 4; i++) {
          this.tone(520, 880, 0.3, 'sawtooth', 0.18, i * 0.6);
          this.tone(880, 520, 0.3, 'sawtooth', 0.18, i * 0.6 + 0.3);
        }
        break;
      case 'bossAttack':
        this.tone(220, 70, 0.22, 'sawtooth', 0.14);
        this.noiseBurst(0.18, 1400, 300, 0.12, 'bandpass');
        break;
      case 'hurt':
        this.tone(260, 70, 0.3, 'sawtooth', 0.28);
        this.noiseBurst(0.25, 1800, 200, 0.3);
        break;
      case 'gameover':
        [440, 370, 311, 220].forEach((f, i) => this.tone(f, f * 0.96, 0.45, 'triangle', 0.22, 0.2 + i * 0.28));
        break;
      case 'levelup':
        [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, f, 0.2, 'square', 0.1, i * 0.09));
        break;
      case 'victory':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.26, 'triangle', 0.2, i * 0.14));
        break;
      case 'click':
        this.tone(660, 880, 0.05, 'triangle', 0.12);
        break;
    }
  }

  // ------------------------------------------------------------ music
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 80);
  }

  stopMusic() {
    this.musicOn = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setIntense(on) {
    this.intense = on;
  }

  schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      this.nextTime = Math.max(this.nextTime, ctx ? ctx.currentTime : 0);
      return;
    }
    const stepDur = (60 / (this.intense ? 142 : 108)) / 2; // 8th notes
    while (this.nextTime < ctx.currentTime + 0.3) {
      const t = this.nextTime - ctx.currentTime;
      const chord = CHORDS[Math.floor(this.step / 8) % 4];
      const s = this.step % 8;
      const bus = this.musicBus;
      if (s % 2 === 0) this.tone(NOTE(chord.bass - 12), NOTE(chord.bass - 12), stepDur * 1.7, this.intense ? 'sawtooth' : 'triangle', this.intense ? 0.2 : 0.3, t, bus);
      const n = chord.arp[[0, 1, 2, 3, 2, 1, 3, 2][s]];
      this.tone(NOTE(n), NOTE(n), stepDur * 0.9, 'square', 0.05, t, bus);
      if (s === 0) this.tone(NOTE(chord.arp[2] + 12), NOTE(chord.arp[2] + 12), stepDur * 7, 'sine', 0.06, t, bus);
      if (s === 0 || s === 4) this.tone(110, 40, 0.14, 'sine', 0.35, t, bus);
      if (this.intense && s % 2 === 1) this.tone(8000, 8000, 0.03, 'square', 0.015, t, bus);
      this.nextTime += stepDur;
      this.step++;
    }
  }

  destroy() {
    this.stopMusic();
    if (this.ctx) this.ctx.close();
    this.ctx = null;
  }
}
