import * as THREE from 'three';
import { clamp } from '../utils/noise.js';

// Simple, cheap weather cycle: clear -> overcast -> rain -> overcast -> clear.
// Rain is drawn as world-space line streaks that follow the player.
export class Weather {
  constructor(scene, quality = 'medium') {
    this.quality = quality;
    this.state = 'clear';
    this.rain = 0;
    this.target = 0;
    this.cloud = 0.18;
    this.cooldown = 70 + Math.random() * 110;
    this.windX = 2.2;
    this.windZ = 0.6;

    const count = quality === 'low' ? 500 : quality === 'high' ? 2600 : 1400;
    this.count = count;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 6);
    this.drops = new Float32Array(count * 4); // x, y, z, speed
    for (let i = 0; i < count; i++) {
      this._reset(i, true);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xc8d8e4, transparent: true, opacity: 0, depthWrite: false, fog: true,
    });
    this.lines = new THREE.LineSegments(geo, mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 3;
    this.group = new THREE.Group();
    this.group.add(this.lines);
    scene.add(this.group);
    this._pos = pos;
    this._needsFill = true;
  }

  _reset(i, anywhere) {
    const r = 15;
    this.drops[i * 4] = (Math.random() * 2 - 1) * r;
    this.drops[i * 4 + 1] = anywhere ? Math.random() * 16 : 12 + Math.random() * 6;
    this.drops[i * 4 + 2] = (Math.random() * 2 - 1) * r;
    this.drops[i * 4 + 3] = 15 + Math.random() * 9;
  }

  set(state) {
    this.state = state;
    this.cooldown = state === 'rain' ? 90 + Math.random() * 90 : 60 + Math.random() * 120;
  }

  get isRaining() { return this.rain > 0.25; }

  update(dt, playerPos, wind = 0.4) {
    // ---- state machine ----
    if (this.state !== 'rain' || this.rain > 0.4) this.cooldown -= dt;
    if (this.cooldown <= 0) {
      const r = Math.random();
      if (this.state === 'clear') this.set(r < 0.45 ? 'overcast' : 'rain');
      else if (this.state === 'rain') this.set(r < 0.6 ? 'overcast' : 'clear');
      else this.set(r < 0.5 ? 'clear' : 'rain');
    }
    const tgt = this.state === 'rain' ? 1 : this.state === 'overcast' ? 0.12 : 0;
    this.target = tgt;
    this.rain += (this.target - this.rain) * Math.min(1, dt * 0.5);
    if (this.rain < 0.004) this.rain = 0;
    const cloudTgt = this.state === 'rain' ? 1 : this.state === 'overcast' ? 0.72 : 0.2;
    this.cloud += (cloudTgt - this.cloud) * Math.min(1, dt * 0.35);
    this.windX = 1.2 + wind * 5;

    const visible = this.rain > 0.02;
    this.lines.visible = visible;
    if (!visible) return;
    this.lines.material.opacity = 0.16 + this.rain * 0.26;
    this.group.position.x = playerPos.x;
    this.group.position.z = playerPos.z;
    this.group.position.y = playerPos.y - 1.5;

    // ---- advance streaks ----
    const pos = this._pos;
    const n = this.count;
    const windX = this.windX;
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      let y = this.drops[o + 1] - this.drops[o + 3] * dt;
      let x = this.drops[o] + windX * dt;
      let z = this.drops[o + 2] + this.windZ * dt;
      if (y < 0 || Math.abs(x) > 16 || Math.abs(z) > 16) {
        this._reset(i, false);
        x = this.drops[o]; y = this.drops[o + 1]; z = this.drops[o + 2];
      } else {
        this.drops[o] = x; this.drops[o + 1] = y; this.drops[o + 2] = z;
      }
      const len = 0.26 + this.drops[o + 3] * 0.016;
      const p = i * 6;
      pos[p] = x; pos[p + 1] = y; pos[p + 2] = z;
      pos[p + 3] = x - windX * 0.012 * this.drops[o + 3]; pos[p + 4] = y + len; pos[p + 5] = z - 0.01;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }

  setQuality(q) {
    this.quality = q;
    this.lines.visible = q !== 'low' && this.rain > 0.02;
  }
}
