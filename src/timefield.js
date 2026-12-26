import * as THREE from 'three';

// ---------- Поле времени: запись, призрак, перемотка ----------
export const REWIND_WINDOW = 8; // секунд истории

export class TimeField {
  constructor(scene) {
    this.scene = scene;
    this.samples = []; // {t, x, y, z, yaw}
    this.window = REWIND_WINDOW;
    this.cooldown = 0;
    this.ghost = null; // {mesh, samples, startT, dur}
    this.now = 0;

    // меш призрака: капсула + голова
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9, transparent: true, opacity: 0.38, depthWrite: false,
    });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.0, 4, 12), mat);
    body.position.y = 0.9;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mat);
    head.position.y = 1.75;
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.62, 32),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.06;
    g.add(body, head, halo);
    g.visible = false;
    this.ghostMesh = g;
    scene.add(g);
  }

  record(t, player) {
    this.now = t;
    this.samples.push({ t, x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw });
    const cutoff = t - this.window;
    while (this.samples.length > 2 && this.samples[0].t < cutoff) this.samples.shift();
  }

  span() {
    if (this.samples.length < 2) return 0;
    return this.samples[this.samples.length - 1].t - this.samples[0].t;
  }

  canRewind() {
    return this.cooldown <= 0 && this.span() >= 3 && !this.ghost;
  }

  // перемотка: игрок возвращается на начало окна, призрак отыгрывает запись
  rewind(t, player) {
    if (!this.canRewind()) return false;
    const s = this.samples.slice();
    this.samples.length = 0;
    const first = s[0];
    player.pos.set(first.x, first.y, first.z);
    player.vel.set(0, 0, 0);
    player.yaw = first.yaw;
    this.ghost = {
      samples: s,
      startT: t,
      dur: s[s.length - 1].t - s[0].t,
      baseT: s[0].t,
      faded: false,
    };
    this.ghostMesh.visible = true;
    this.cooldown = 1.5;
    return true;
  }

  ghostActive() {
    return !!this.ghost;
  }

  // позиция призрака в момент (t - startT); null если запись кончилась
  ghostPose(t) {
    if (!this.ghost) return null;
    const gt = t - this.ghost.startT;
    if (gt > this.ghost.dur + 0.6) return null;
    const s = this.ghost.samples;
    const rel = gt; // относительно startT; sample times относительно baseT
    // ищем отрезок
    let lo = 0, hi = s.length - 1;
    const target = this.ghost.baseT + rel;
    if (target <= s[0].t) return s[0];
    if (target >= s[hi].t) return s[hi];
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (s[mid].t <= target) lo = mid; else hi = mid;
    }
    const a = s[lo], b = s[hi];
    const f = (target - a.t) / Math.max(1e-6, b.t - a.t);
    return {
      x: a.x + (b.x - a.x) * f,
      y: a.y + (b.y - a.y) * f,
      z: a.z + (b.z - a.z) * f,
      yaw: a.yaw + (b.yaw - a.yaw) * f,
      fade: gt > this.ghost.dur ? Math.max(0, 1 - (gt - this.ghost.dur) / 0.6) : 1,
    };
  }

  update(dt, t, plates, terrain) {
    this.now = t;
    if (this.cooldown > 0) this.cooldown -= dt;
    if (!this.ghost) return;
    const pose = this.ghostPose(t);
    if (!pose) {
      this.ghostMesh.visible = false;
      this.ghost = null;
      return;
    }
    this.ghostMesh.position.set(pose.x, pose.y, pose.z);
    this.ghostMesh.rotation.y = pose.yaw;
    const m = this.ghostMesh.children[0].material;
    m.opacity = 0.38 * pose.fade;
    // призрак наступает на плиты
    for (const p of plates) {
      const dx = pose.x - p.x, dz = pose.z - p.z;
      const gy = terrain.sampleHeight(p.x, p.z);
      if (dx * dx + dz * dz < p.radius * p.radius && Math.abs(pose.y - gy) < 2.5) {
        p.ghostOn = true;
      }
    }
  }
}
