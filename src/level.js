import * as THREE from 'three';

// ---------- Уровень: временные плиты, портал, осколки, подсказки ----------
export class Level {
  constructor(scene, terrain) {
    this.scene = scene;
    this.terrain = terrain;
    this.unlocked = false;
    this.won = false;
    this.hintsShown = new Set();
    this.ghostUsedOnce = false;
    this.collectedShards = 0;

    // --- осколки времени (необязательные collectibles) ---
    this.shards = [
      { x: 18, z: -18 },
      { x: -18, z: 24 },
      { x: -40, z: -22 },
    ].map((s) => ({
      ...s,
      collected: false,
      mesh: new THREE.Mesh(
        new THREE.OctahedronGeometry(0.55),
        new THREE.MeshStandardMaterial({
          color: 0x164e63, emissive: new THREE.Color(0x22d3ee), emissiveIntensity: 1.6,
          roughness: 0.25, metalness: 0.7,
        })
      ),
    }));
    for (const s of this.shards) {
      s.mesh.position.set(s.x, terrain.sampleHeight(s.x, s.z) + 1.2, s.z);
      scene.add(s.mesh);
    }

    // --- временные плиты ---
    this.plates = [
      { x: -28, z: -14, radius: 2.2, active: false, wasActive: false, ghostOn: false, mesh: null, ring: null, light: null },
      { x: -28, z: 14, radius: 2.2, active: false, wasActive: false, ghostOn: false, mesh: null, ring: null, light: null },
    ];
    for (const p of this.plates) {
      const gY = terrain.sampleHeight(p.x, p.z);
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(p.radius, p.radius + 0.25, 0.3, 40),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b, roughness: 0.4, metalness: 0.6,
          emissive: new THREE.Color(0x881337), emissiveIntensity: 0.8,
        })
      );
      mesh.position.set(p.x, gY + 0.15, p.z);
      mesh.castShadow = true;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(p.radius + 0.25, 0.06, 10, 48),
        new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.8 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, gY + 0.05, p.z);
      const light = new THREE.PointLight(0x22d3ee, 0, 14, 2);
      light.position.set(p.x, gY + 1.6, p.z);
      scene.add(mesh, ring, light);
      p.mesh = mesh;
      p.ring = ring;
      p.light = light;
    }

    // --- портал ---
    this.portal = { x: -48, z: 0, radius: 2.4, group: null, torus: null, disc: null, light: null };
    const gY = terrain.sampleHeight(this.portal.x, this.portal.z);
    const group = new THREE.Group();
    group.position.set(this.portal.x, gY + 2.3, this.portal.z);
    group.rotation.y = Math.PI / 2; // плоскость портала — YZ (лицом к игроку)
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(this.portal.radius, 0.16, 16, 64),
      new THREE.MeshStandardMaterial({
        color: 0x111827, emissive: new THREE.Color(0xfb7185), emissiveIntensity: 1.6,
        roughness: 0.3, metalness: 0.8,
      })
    );
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(this.portal.radius - 0.1, 48),
      new THREE.MeshBasicMaterial({
        color: 0xfb7185, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false,
      })
    );
    const light = new THREE.PointLight(0xfb7185, 8, 20, 2);
    group.add(torus, disc, light);
    torus.castShadow = true;
    scene.add(group);
    this.portal.group = group;
    this.portal.torus = torus;
    this.portal.disc = disc;
    this.portal.light = light;

    // --- подсказки ---
    this.hints = [
      {
        id: 'canyon',
        cond: (pl) => pl.pos.x > 2 && pl.pos.x < 20 && Math.abs(pl.pos.z) < 25,
        text: 'РАСЩЕЛИНА. Зажмите F и наведите прицел на дно — поднимите мост из самого пространства. (G — опустить обратно)',
      },
      {
        id: 'plate',
        cond: (pl) => Math.hypot(pl.pos.x + 28, pl.pos.z - (pl.pos.z > 0 ? 14 : -14)) < 14,
        text: 'ВРЕМЕННАЯ ПЛИТА. Она активна, только пока на ней кто-то стоит. Встаньте на плиту и нажмите T — перемотка на 8 секунд оставит там вашего призрака.',
      },
      {
        id: 'portal',
        cond: (pl) => Math.hypot(pl.pos.x + 48, pl.pos.z) < 12 && !this.unlocked,
        text: 'ПОРТАЛ ЗАПЕРТ. Ему нужны ОБЕ плиты одновременно. Призрак (T) может стоять на одной, пока вы добегаете до другой.',
      },
      {
        id: 'ghost',
        cond: () => this.ghostUsedOnce,
        text: 'Призрак повторяет ваши последние 8 секунд и умеет наступать на плиты. Действуйте быстро — он исчезает!',
      },
    ];
  }

  plateGroundY(p) {
    return this.terrain.sampleHeight(p.x, p.z);
  }

  update(dt, t, player) {
    // осколки времени: вращение, левитация, сбор
    for (const s of this.shards) {
      if (s.collected) continue;
      s.mesh.rotation.y += dt * 2;
      s.mesh.rotation.x = Math.sin(t * 1.3 + s.x) * 0.3;
      s.mesh.position.y = this.terrain.sampleHeight(s.x, s.z) + 1.2 + Math.sin(t * 2 + s.z) * 0.25;
      const dx = player.pos.x - s.x, dz = player.pos.z - s.z;
      const dy = player.pos.y + 1 - s.mesh.position.y;
      if (dx * dx + dz * dz + dy * dy < 1.9 * 1.9) {
        s.collected = true;
        s.mesh.visible = false;
        this.collectedShards++;
        if (this.onShard) this.onShard(this.collectedShards, this.shards.length);
      }
    }

    // плиты следуют за деформацией поверхности
    for (const p of this.plates) {
      const gy = this.plateGroundY(p);
      p.mesh.position.y = gy + 0.15;
      p.ring.position.y = gy + 0.05;
      p.light.position.y = gy + 1.6;
      const dx = player.pos.x - p.x, dz = player.pos.z - p.z;
      const playerOn = dx * dx + dz * dz < p.radius * p.radius && Math.abs(player.pos.y - gy) < 2.5;
      p.active = playerOn || p.ghostOn;
      p.ghostOn = false;
      const on = p.active;
      if (on !== p.wasActive && this.onPlate) this.onPlate(p, on);
      p.wasActive = on;
      p.mesh.material.emissive.setHex(on ? 0x22d3ee : 0x881337);
      p.mesh.material.emissiveIntensity = on ? 2.2 : 0.8;
      p.ring.material.color.setHex(on ? 0x67e8f9 : 0xfb7185);
      p.light.intensity = on ? 10 : 0;
      p.ring.scale.setScalar(1 + 0.06 * Math.sin(t * 4 + p.x));
    }

    // портал
    const allActive = this.plates.every((p) => p.active);
    if (allActive && !this.unlocked) {
      this.unlocked = true;
      if (this.onUnlock) this.onUnlock();
    }
    const un = this.unlocked;
    const col = un ? 0x22d3ee : 0xfb7185;
    this.portal.torus.material.emissive.setHex(col);
    this.portal.disc.material.color.setHex(col);
    this.portal.light.color.setHex(col);
    this.portal.light.intensity = un ? 14 : 8;
    this.portal.disc.material.opacity = un ? 0.3 + 0.12 * Math.sin(t * 3) : 0.1;
    this.portal.group.rotation.z += dt * (un ? 1.4 : 0.25);
    const gy = this.terrain.sampleHeight(this.portal.x, this.portal.z);
    this.portal.group.position.y = gy + 2.3;

    // победа: игрок внутри открытого портала
    if (!this.won && un) {
      const dx = player.pos.x - this.portal.x;
      const dz = player.pos.z - this.portal.z;
      const dy = player.pos.y + 1 - this.portal.group.position.y;
      if (dx * dx + dz * dz < 2.6 * 2.6 && Math.abs(dy) < 3) {
        this.won = true;
      }
    }

    // подсказки
    if (!this.won) {
      for (const h of this.hints) {
        if (!this.hintsShown.has(h.id) && h.cond(player)) {
          this.hintsShown.add(h.id);
          if (this.onHint) this.onHint(h.text);
        }
      }
    }
  }

  reset() {
    this.unlocked = false;
    this.won = false;
    this.hintsShown.clear();
    this.ghostUsedOnce = false;
    this.collectedShards = 0;
    for (const p of this.plates) { p.active = false; p.ghostOn = false; p.wasActive = false; }
    for (const s of this.shards) { s.collected = false; s.mesh.visible = true; }
  }
}
