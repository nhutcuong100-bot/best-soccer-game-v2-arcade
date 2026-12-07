// audio.js — every sound is synthesised with WebAudio, so the game ships no
// audio files and makes no network request. Silent until the first gesture.
export class SoundBank {
  constructor() {
    this.ctx = null;
  }

  unlock() {
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch { /* a silent game is still a game */ }
  }

  tone(freq, dur, type, gain, slideTo) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      amp.gain.setValueAtTime(gain, t0);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(amp).connect(this.ctx.destination);
      osc.start(t0); osc.stop(t0 + dur);
    } catch { /* ignore */ }
  }

  noise(dur, gain) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const amp = this.ctx.createGain();
      amp.gain.setValueAtTime(gain, t0);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(amp).connect(this.ctx.destination);
      src.start(t0);
    } catch { /* ignore */ }
  }

  kick(power) { this.tone(150 + power * 60, 0.12, 'sine', 0.25, 60); this.noise(0.05, 0.12); }
  pass() { this.tone(420, 0.07, 'triangle', 0.12, 300); }
  bounce() { this.tone(180, 0.06, 'sine', 0.10, 90); }
  whistle(long) {
    this.tone(2350, long ? 0.7 : 0.25, 'square', 0.06);
    if (long) setTimeout(() => this.tone(2350, 0.5, 'square', 0.06), 220);
  }
  goalCheer() {
    this.noise(1.4, 0.28);
    this.tone(523, 0.18, 'triangle', 0.14);
    setTimeout(() => this.tone(659, 0.18, 'triangle', 0.14), 140);
    setTimeout(() => this.tone(784, 0.3, 'triangle', 0.16), 280);
  }
}
