// Procedural soundscape — no audio files, everything synthesised in WebAudio.
export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.master = null;
    this._birdTimer = 2;
    this._cricketTimer = 1;
    this._crackleTimer = 0.5;
    this._heartTimer = 0;
    this._breathTimer = 0;
    this._ambient = {};
    this.night = 0;
    this.fireDist = 99;
    this.waterDist = 99;
    this.windLevel = 0.5;
    this.enabled = true;
  }

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.75;
    this.master.connect(this.ctx.destination);
    this.ready = true;

    // noise buffer
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    this.noiseBuffer = buf;
    const white = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const wd = white.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;
    this.whiteBuffer = white;

    this._startWind();
    this._startWater();
    this._startFire();
    this._startRain();
  }

  _noiseSource(buffer = this.noiseBuffer, loop = false) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    return src;
  }

  _startWind() {
    const src = this._noiseSource(this.noiseBuffer, true);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.0;
    src.connect(lp).connect(gain).connect(this.master);
    src.start();
    this._ambient.wind = { gain, lp };
  }

  _startWater() {
    const src = this._noiseSource(this.whiteBuffer, true);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(bp).connect(gain).connect(this.master);
    src.start();
    this._ambient.water = { gain, bp };
  }

  _startFire() {
    const src = this._noiseSource(this.whiteBuffer, true);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 1400;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 5200;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(hp).connect(lp).connect(gain).connect(this.master);
    src.start();
    this._ambient.fire = { gain };
  }

  _startRain() {
    const src = this._noiseSource(this.whiteBuffer, true);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 700;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.4;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(hp).connect(bp).connect(gain).connect(this.master);
    src.start();
    this._ambient.rain = { gain, bp };
  }

  update(dt, { night, fireDist, waterDist, windLevel, health, stamina, moving, rain = 0 }) {
    if (!this.ready) return;
    this.night = night;
    this.ctx.resume?.();
    const t = this.ctx.currentTime;
    const wind = this._ambient.wind;
    if (wind) {
      const target = 0.035 + night * 0.02 + windLevel * 0.03;
      wind.gain.gain.setTargetAtTime(target, t, 0.8);
      wind.lp.frequency.setTargetAtTime(320 + windLevel * 420, t, 1.2);
    }
    const water = this._ambient.water;
    if (water) {
      const prox = Math.max(0, 1 - waterDist / 26);
      water.gain.gain.setTargetAtTime(0.05 * prox * prox, t, 0.4);
    }
    const fire = this._ambient.fire;
    if (fire) {
      const prox = Math.max(0, 1 - fireDist / 16);
      fire.gain.gain.setTargetAtTime(0.035 * prox * prox, t, 0.25);
    }
    const rainBed = this._ambient.rain;
    if (rainBed) {
      rainBed.gain.gain.setTargetAtTime(0.09 * rain, t, 1.4);
      rainBed.bp.frequency.setTargetAtTime(1900 + rain * 1600, t, 2.0);
    }

    // birds by day
    this._birdTimer -= dt;
    if (this._birdTimer <= 0) {
      this._birdTimer = 1.4 + Math.random() * 5.5;
      if (night < 0.4 && Math.random() < 0.7) this._bird();
    }
    // crickets at night
    this._cricketTimer -= dt;
    if (this._cricketTimer <= 0) {
      this._cricketTimer = 0.5 + Math.random() * 1.6;
      if (night > 0.5) this._cricket();
    }
    // fire crackle
    this._crackleTimer -= dt;
    if (this._crackleTimer <= 0) {
      this._crackleTimer = 0.18 + Math.random() * 1.2;
      if (fireDist < 18) this._crackle(fireDist);
    }
    // heartbeat when hurt
    if (health < 40) {
      this._heartTimer -= dt;
      if (this._heartTimer <= 0) {
        this._heartTimer = 0.55 + (health / 40) * 0.7;
        this._heart();
      }
    }
    if (stamina < 35 && moving) {
      this._breathTimer -= dt;
      if (this._breathTimer <= 0) {
        this._breathTimer = 0.9 + Math.random() * 0.4;
        this._breath();
      }
    }
  }

  _env(node, gain, attack, decay, t0 = 0) {
    const t = this.ctx.currentTime + t0;
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return t;
  }

  _bird() {
    const t = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(pan).connect(this.master);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const base = 2200 + Math.random() * 1800;
    const notes = 2 + Math.floor(Math.random() * 4);
    osc.frequency.setValueAtTime(base, t);
    for (let i = 0; i < notes; i++) {
      osc.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.5), t + i * 0.075);
    }
    const amp = 0.018 + Math.random() * 0.02;
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < notes; i++) {
      g.gain.setValueAtTime(amp, t + i * 0.075 + 0.01);
      g.gain.setValueAtTime(0.0001, t + i * 0.075 + 0.06);
    }
    osc.connect(g);
    osc.start(t);
    osc.stop(t + notes * 0.08 + 0.1);
  }

  _cricket() {
    const t = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(pan).connect(this.master);
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 3800 + Math.random() * 900;
    for (let i = 0; i < 3; i++) {
      g.gain.setValueAtTime(0.006, t + i * 0.06);
      g.gain.setValueAtTime(0.0001, t + i * 0.06 + 0.03);
    }
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  _crackle(dist) {
    const t = this.ctx.currentTime;
    const src = this._noiseSource(this.whiteBuffer);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 800 + Math.random() * 2600; bp.Q.value = 1.5;
    const g = this.ctx.createGain();
    const vol = 0.05 * Math.max(0.1, 1 - dist / 18) * (0.4 + Math.random());
    g.gain.value = 0;
    src.connect(bp).connect(g).connect(this.master);
    const t0 = t;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05 + Math.random() * 0.08);
    src.start(t0);
    src.stop(t0 + 0.2);
  }

  _heart() {
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(58, t + i * 0.16);
      osc.frequency.exponentialRampToValueAtTime(36, t + i * 0.16 + 0.12);
      g.gain.setValueAtTime(0.0001, t + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.16, t + i * 0.16 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + 0.16);
      osc.connect(g).connect(this.master);
      osc.start(t + i * 0.16);
      osc.stop(t + i * 0.16 + 0.2);
    }
  }

  _breath() {
    const t = this.ctx.currentTime;
    const src = this._noiseSource(this.noiseBuffer);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    src.connect(bp).connect(g).connect(this.master);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.045, t + 0.25);
    g.gain.linearRampToValueAtTime(0.0001, t + 0.6);
    src.start(t);
    src.stop(t + 0.7);
  }

  footstep(surface, intensity = 0.6) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const src = this._noiseSource(this.whiteBuffer);
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    let freq = 850, q = 0.7, vol = 0.055 * intensity, dur = 0.11;
    if (surface === 'rock') { freq = 2200; q = 1.2; vol *= 1.15; dur = 0.09; }
    if (surface === 'water') { freq = 1100; q = 0.6; vol *= 1.5; dur = 0.26; }
    f.type = 'bandpass'; f.frequency.value = freq + Math.random() * 300; f.Q.value = q;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
    if (surface === 'water') {
      const src2 = this._noiseSource(this.whiteBuffer);
      const f2 = this.ctx.createBiquadFilter();
      f2.type = 'highpass'; f2.frequency.value = 1800;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.02 * intensity;
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      src2.connect(f2).connect(g2).connect(this.master);
      src2.start(t); src2.stop(t + 0.35);
    }
  }

  swing() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const src = this._noiseSource(this.whiteBuffer);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.setValueAtTime(1400, t); bp.frequency.exponentialRampToValueAtTime(400, t + 0.16); bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t); src.stop(t + 0.25);
  }

  hit(flesh = false) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(flesh ? 120 : 80, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.13, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.2);
    const src = this._noiseSource(this.whiteBuffer);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = flesh ? 900 : 2400;
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.06, t);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    src.connect(f).connect(g2).connect(this.master);
    src.start(t); src.stop(t + 0.15);
  }

  eat() {
    if (!this.ready) return;
    for (let i = 0; i < 3; i++) {
      const t = this.ctx.currentTime + i * 0.16;
      const src = this._noiseSource(this.whiteBuffer);
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 700; f.Q.value = 1.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      src.connect(f).connect(g).connect(this.master);
      src.start(t); src.stop(t + 0.15);
    }
  }

  drink() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const tt = t + i * 0.18;
      osc.frequency.setValueAtTime(240 + Math.random() * 120, tt);
      osc.frequency.exponentialRampToValueAtTime(520, tt + 0.08);
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.exponentialRampToValueAtTime(0.02, tt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.1);
      osc.connect(g).connect(this.master);
      osc.start(tt); osc.stop(tt + 0.12);
    }
  }

  howl(distance = 50) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const vol = Math.max(0.008, 0.11 * (1 - Math.min(1, distance / 120)));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const vib = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    vib.frequency.value = 5.2; vibGain.gain.value = 8;
    vib.connect(vibGain).connect(osc.frequency);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.linearRampToValueAtTime(520, t + 0.7);
    osc.frequency.linearRampToValueAtTime(600, t + 1.6);
    osc.frequency.linearRampToValueAtTime(360, t + 3.4);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.5);
    g.gain.setValueAtTime(vol, t + 2.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.8);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 4);
    vib.start(t); vib.stop(t + 4);
    // answer, further away
    if (Math.random() < 0.6) {
      const t2 = t + 4.2;
      const osc2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(300, t2);
      osc2.frequency.linearRampToValueAtTime(560, t2 + 0.8);
      osc2.frequency.linearRampToValueAtTime(420, t2 + 2.6);
      g2.gain.setValueAtTime(0.0001, t2);
      g2.gain.exponentialRampToValueAtTime(vol * 0.5, t2 + 0.6);
      g2.gain.exponentialRampToValueAtTime(0.0001, t2 + 3);
      osc2.connect(g2).connect(this.master);
      osc2.start(t2); osc2.stop(t2 + 3.2);
    }
  }

  ignite() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const src = this._noiseSource(this.whiteBuffer);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.5);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    src.connect(f).connect(g).connect(this.master);
    src.start(t); src.stop(t + 0.8);
  }

  bow() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.25);
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(g).connect(this.master);
    osc.start(t); osc.stop(t + 0.35);
  }
}
