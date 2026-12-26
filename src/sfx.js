// ---------- Синтезированный звук через WebAudio (без внешних файлов) ----------
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.45;
    this.master.connect(this.ctx.destination);
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone({ f = 440, f2 = null, dur = 0.15, type = 'sine', vol = 0.25, delay = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.3, vol = 0.25, delay = 0, freq = 1200, q = 1 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = freq;
    flt.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  jump() { this.tone({ f: 280, f2: 540, dur: 0.12, type: 'square', vol: 0.10 }); }
  land() { this.noise({ dur: 0.12, vol: 0.15, freq: 500 }); }
  fall() {
    this.noise({ dur: 0.5, vol: 0.3, freq: 900 });
    this.tone({ f: 220, f2: 55, dur: 0.5, type: 'sawtooth', vol: 0.15 });
  }
  rewind() {
    this.noise({ dur: 0.55, vol: 0.3, freq: 2400, q: 2 });
    this.tone({ f: 900, f2: 120, dur: 0.55, type: 'sine', vol: 0.2 });
    this.tone({ f: 1200, f2: 200, dur: 0.4, type: 'triangle', vol: 0.08, delay: 0.05 });
  }
  plate(on) {
    if (on) this.tone({ f: 660, f2: 990, dur: 0.14, type: 'triangle', vol: 0.2 });
    else this.tone({ f: 392, f2: 262, dur: 0.14, type: 'triangle', vol: 0.12 });
  }
  shard() {
    this.tone({ f: 880, f2: 1318, dur: 0.12, type: 'sine', vol: 0.2 });
    this.tone({ f: 1760, dur: 0.2, type: 'sine', vol: 0.08, delay: 0.06 });
  }
  unlock() {
    [523.25, 659.25, 783.99].forEach((f, i) =>
      this.tone({ f, dur: 0.35, type: 'triangle', vol: 0.18, delay: i * 0.09 }));
  }
  win() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      this.tone({ f, dur: 0.5, type: 'triangle', vol: 0.2, delay: i * 0.12 }));
  }
}
