import * as THREE from 'three';
import { mulberry32, clamp } from '../utils/noise.js';

export const SPECIES = {
  deer: { name: 'Олень', flee: 26, walk: 1.0, run: 7.2, health: 70, radius: 0.9, height: 1.6, meat: 4, hide: 1, hostile: false },
  rabbit: { name: 'Заяц', flee: 9, walk: 0.7, run: 4.8, health: 16, radius: 0.3, height: 0.3, meat: 1, hide: 0, hostile: false },
  wolf: { name: 'Волк', flee: 0, walk: 1.3, run: 6.2, health: 55, radius: 0.7, height: 0.75, meat: 3, hide: 1, hostile: true },
};

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export class Animals {
  constructor(scene, terrain, textures, quality = 'medium', rng = mulberry32(99)) {
    this.scene = scene;
    this.terrain = terrain;
    this.T = textures;
    this.rng = rng;
    this.list = [];
    this.quality = quality;
    this.onDeath = () => {};
    this.onHowl = () => {};
    this.onAttackPlayer = () => {};
    this.onSound = () => {};
    this.time = 0;
    this._howlTimer = 20;
    this._materials = this._makeMaterials();
    this._geometries = {};
  }

  _makeMaterials() {
    const T = this.T;
    const rep = (tex, x, y) => { const c = tex.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
    return {
      deer: new THREE.MeshStandardMaterial({ map: rep(T.furBrown, 2, 2), roughness: 0.92, color: 0xbfa98d }),
      wolf: new THREE.MeshStandardMaterial({ map: rep(T.furGray, 2, 2), roughness: 0.9, color: 0xb8b8b2 }),
      rabbit: new THREE.MeshStandardMaterial({ map: rep(T.furWhite, 2, 2), roughness: 0.95, color: 0xd8d0bd }),
      antler: new THREE.MeshStandardMaterial({ color: 0xb6a58a, roughness: 0.8 }),
      eye: new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.25 }),
      nose: new THREE.MeshStandardMaterial({ color: 0x241c18, roughness: 0.5 }),
      hoof: new THREE.MeshStandardMaterial({ color: 0x2b2620, roughness: 0.7 }),
    };
  }

  _geo(key, fn) {
    if (!this._geometries[key]) this._geometries[key] = fn();
    return this._geometries[key];
  }

  _makeLeg(mat, len = 0.8, r = 0.045) {
    const pivot = new THREE.Group();
    const upper = mesh(new THREE.CylinderGeometry(r * 0.85, r, len * 0.55, 6), mat, 0, -len * 0.28, 0);
    const lower = mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.75, len * 0.5, 6), mat, 0, -len * 0.72, 0);
    const hoof = mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.9, len * 0.08, 6), this._materials.hoof, 0, -len * 0.96, 0);
    pivot.add(upper, lower, hoof);
    return pivot;
  }

  _buildDeer(male) {
    const M = this._materials;
    const g = new THREE.Group();
    const bodyGeo = this._geo('deerBody', () => new THREE.SphereGeometry(0.45, 18, 14));
    const body = mesh(bodyGeo, M.deer, 0, 1.02, 0);
    body.scale.set(1.55, 1.0, 0.78);
    g.add(body);
    const chest = mesh(this._geo('deerChest', () => new THREE.SphereGeometry(0.3, 14, 12)), M.deer, 0, 1.08, 0.42);
    chest.scale.set(1.0, 1.1, 0.9);
    g.add(chest);
    const neck = mesh(this._geo('deerNeck', () => new THREE.CylinderGeometry(0.1, 0.16, 0.72, 8)), M.deer, 0, 1.42, 0.58);
    neck.rotation.x = -0.5;
    g.add(neck);
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.7, 0.8);
    const head = mesh(this._geo('deerHead', () => new THREE.SphereGeometry(0.14, 12, 10)), M.deer, 0, 0, 0);
    head.scale.set(1, 0.9, 1.35);
    const nose = mesh(this._geo('deerNose', () => new THREE.SphereGeometry(0.045, 8, 6)), M.nose, 0, -0.02, 0.17);
    headGroup.add(head, nose);
    const earGeo = this._geo('deerEar', () => new THREE.ConeGeometry(0.05, 0.19, 6));
    const earL = mesh(earGeo, M.deer, -0.11, 0.14, -0.02);
    earL.rotation.z = 0.5; earL.rotation.x = -0.3;
    const earR = mesh(earGeo, M.deer, 0.11, 0.14, -0.02);
    earR.rotation.z = -0.5; earR.rotation.x = -0.3;
    headGroup.add(earL, earR);
    const eyeGeo = this._geo('eye', () => new THREE.SphereGeometry(0.022, 6, 5));
    headGroup.add(mesh(eyeGeo, M.eye, -0.1, 0.03, 0.09), mesh(eyeGeo, M.eye, 0.1, 0.03, 0.09));
    if (male) {
      const antlerGeo = this._geo('antler', () => new THREE.CylinderGeometry(0.012, 0.022, 0.5, 5));
      for (const side of [-1, 1]) {
        const base = mesh(antlerGeo, M.antler, side * 0.08, 0.22, -0.02);
        base.rotation.z = side * 0.45;
        base.rotation.x = -0.15;
        headGroup.add(base);
        const tine = mesh(this._geo('tine', () => new THREE.CylinderGeometry(0.008, 0.014, 0.28, 4)), M.antler, side * 0.17, 0.36, 0.02);
        tine.rotation.z = side * 0.9;
        headGroup.add(tine);
        const tine2 = mesh(this._geo('tine2', () => new THREE.CylinderGeometry(0.007, 0.012, 0.22, 4)), M.antler, side * 0.22, 0.3, 0.12);
        tine2.rotation.z = side * 0.5; tine2.rotation.x = 0.55;
        headGroup.add(tine2);
      }
    }
    g.add(headGroup);
    const tail = mesh(this._geo('deerTail', () => new THREE.ConeGeometry(0.07, 0.22, 6)), M.deer, 0, 1.18, -0.66);
    tail.rotation.x = 1.9;
    g.add(tail);
    const legs = [];
    for (const [x, z] of [[-0.27, 0.42], [0.27, 0.42], [-0.27, -0.42], [0.27, -0.42]]) {
      const leg = this._makeLeg(M.deer, 0.92, 0.05);
      leg.position.set(x, 0.9, z);
      g.add(leg);
      legs.push(leg);
    }
    return { group: g, legs, headGroup, body, kind: 'deer' };
  }

  _buildWolf() {
    const M = this._materials;
    const g = new THREE.Group();
    const body = mesh(this._geo('wolfBody', () => new THREE.SphereGeometry(0.32, 16, 12)), M.wolf, 0, 0.72, 0);
    body.scale.set(1.7, 0.92, 0.72);
    g.add(body);
    const chest = mesh(this._geo('wolfChest', () => new THREE.SphereGeometry(0.24, 12, 10)), M.wolf, 0, 0.75, 0.33);
    chest.scale.set(0.95, 1.15, 0.9);
    g.add(chest);
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.95, 0.55);
    const head = mesh(this._geo('wolfHead', () => new THREE.SphereGeometry(0.13, 12, 10)), M.wolf, 0, 0, 0);
    head.scale.set(1.05, 0.95, 1.1);
    const snout = mesh(this._geo('wolfSnout', () => new THREE.CylinderGeometry(0.045, 0.085, 0.22, 8)), M.wolf, 0, -0.035, 0.15);
    snout.rotation.x = Math.PI / 2 + 0.08;
    const nose = mesh(this._geo('wolfNose', () => new THREE.SphereGeometry(0.032, 6, 5)), M.nose, 0, -0.03, 0.27);
    const earGeo = this._geo('wolfEar', () => new THREE.ConeGeometry(0.045, 0.15, 5));
    const earL = mesh(earGeo, M.wolf, -0.075, 0.12, -0.02); earL.rotation.z = 0.22;
    const earR = mesh(earGeo, M.wolf, 0.075, 0.12, -0.02); earR.rotation.z = -0.22;
    headGroup.add(head, snout, nose, earL, earR);
    const eyeGeo = this._geo('eye', () => new THREE.SphereGeometry(0.018, 6, 5));
    const glowEye = new THREE.MeshStandardMaterial({ color: 0x6a7a30, emissive: 0x7a9a30, emissiveIntensity: 0.55, roughness: 0.3 });
    headGroup.add(mesh(eyeGeo, glowEye, -0.07, 0.03, 0.078), mesh(eyeGeo, glowEye, 0.07, 0.03, 0.078));
    g.add(headGroup);
    const tail = mesh(this._geo('wolfTail', () => new THREE.CylinderGeometry(0.03, 0.1, 0.65, 6)), M.wolf, 0, 0.78, -0.6);
    tail.rotation.x = 1.05; tail.rotation.z = 0.12;
    g.add(tail);
    const legs = [];
    for (const [x, z] of [[-0.18, 0.3], [0.18, 0.3], [-0.18, -0.3], [0.18, -0.3]]) {
      const leg = this._makeLeg(M.wolf, 0.68, 0.04);
      leg.position.set(x, 0.62, z);
      g.add(leg);
      legs.push(leg);
    }
    return { group: g, legs, headGroup, body, kind: 'wolf', tail };
  }

  _buildRabbit() {
    const M = this._materials;
    const g = new THREE.Group();
    const body = mesh(this._geo('rabBody', () => new THREE.SphereGeometry(0.17, 12, 10)), M.rabbit, 0, 0.2, 0);
    body.scale.set(1.35, 1.0, 1.0);
    g.add(body);
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.29, 0.15);
    const head = mesh(this._geo('rabHead', () => new THREE.SphereGeometry(0.11, 10, 8)), M.rabbit, 0, 0, 0);
    head.scale.set(0.95, 1.0, 1.1);
    const nose = mesh(this._geo('rabNose', () => new THREE.SphereGeometry(0.02, 5, 4)), M.nose, 0, -0.02, 0.11);
    const earGeo = this._geo('rabEar', () => new THREE.SphereGeometry(0.035, 6, 6));
    const earL = mesh(earGeo, M.rabbit, -0.045, 0.14, -0.01); earL.scale.set(0.6, 3.6, 0.55); earL.rotation.z = 0.18;
    const earR = mesh(earGeo, M.rabbit, 0.045, 0.14, -0.01); earR.scale.set(0.6, 3.6, 0.55); earR.rotation.z = -0.18;
    headGroup.add(head, nose, earL, earR);
    const eyeGeo = this._geo('eye', () => new THREE.SphereGeometry(0.015, 5, 4));
    headGroup.add(mesh(eyeGeo, M.eye, -0.07, 0.02, 0.05), mesh(eyeGeo, M.eye, 0.07, 0.02, 0.05));
    g.add(headGroup);
    const tail = mesh(this._geo('rabTail', () => new THREE.SphereGeometry(0.055, 6, 5)), M.rabbit, 0, 0.25, -0.21);
    g.add(tail);
    const legs = [];
    for (const [x, z] of [[-0.09, 0.12], [0.09, 0.12], [-0.1, -0.11], [0.1, -0.11]]) {
      const leg = this._makeLeg(M.rabbit, 0.2, 0.02);
      leg.position.set(x, 0.15, z);
      g.add(leg);
      legs.push(leg);
    }
    return { group: g, legs, headGroup, body, kind: 'rabbit' };
  }

  spawn(kind, x, z, farFrom = null, force = false) {
    if (farFrom && Math.hypot(x - farFrom.x, z - farFrom.z) < 35) return null;
    const h = this.terrain.heightAt(x, z);
    if (!force && (h < 1.3 || this.terrain.slopeAt(x, z) > 0.5)) return null;
    let built;
    if (kind === 'deer') built = this._buildDeer(this.rng() > 0.45);
    else if (kind === 'wolf') built = this._buildWolf();
    else built = this._buildRabbit();
    const group = built.group;
    group.position.set(x, h, z);
    group.rotation.y = this.rng() * Math.PI * 2;
    const species = SPECIES[kind];
    const scale = kind === 'deer' ? 0.92 + this.rng() * 0.22 : kind === 'wolf' ? 0.9 + this.rng() * 0.2 : 0.9 + this.rng() * 0.25;
    group.scale.setScalar(scale);
    this.scene.add(group);
    const a = {
      ...built, species, kind, pos: new THREE.Vector3(x, h, z), yaw: group.rotation.y,
      health: species.health, maxHealth: species.health, state: 'idle', timer: 2 + this.rng() * 4,
      speed: 0, wantYaw: group.rotation.y, legPhase: this.rng() * 6, attackCd: 0, dead: false,
      idleHead: 0, scale, anger: 0, spawnShy: 0, fallT: 0, soundTimer: 5 + this.rng() * 20,
    };
    this.list.push(a);
    return a;
  }

  populate(spawnPoint) {
    const rng = this.rng;
    const targetDeer = this.quality === 'low' ? 7 : 11;
    const targetRabbit = this.quality === 'low' ? 8 : 14;
    let deer = 0, rabbit = 0, tries = 0;
    while ((deer < targetDeer || rabbit < targetRabbit) && tries < 800) {
      tries++;
      const a = rng() * Math.PI * 2;
      const r = 28 + Math.pow(rng(), 0.7) * 130;
      const x = spawnPoint.x + Math.cos(a) * r;
      const z = spawnPoint.z + Math.sin(a) * r;
      if (Math.abs(x) > 190 || Math.abs(z) > 190) continue;
      if (deer < targetDeer && rng() > 0.35) {
        if (this.spawn('deer', x, z, spawnPoint)) deer++;
      } else if (rabbit < targetRabbit) {
        if (this.spawn('rabbit', x, z, spawnPoint)) rabbit++;
      }
    }
    for (let i = 0; i < 3; i++) {
      const a = rng() * Math.PI * 2;
      const r = 95 + rng() * 80;
      this.spawn('wolf', spawnPoint.x + Math.cos(a) * r, spawnPoint.z + Math.sin(a) * r);
    }
  }

  update(dt, playerPos, nightFactor, nearFire, gameTime) {
    this.time += dt;
    this._howlTimer -= dt;
    if (nightFactor > 0.55 && this._howlTimer <= 0) {
      this._howlTimer = 35 + this.rng() * 55;
      const wolf = this.list.find((a) => a.kind === 'wolf' && !a.dead);
      if (wolf) this.onHowl(wolf.pos.distanceTo(playerPos));
    }

    for (const a of this.list) {
      if (a.dead) {
        a.fallT = Math.min(1, a.fallT + dt * 1.6);
        a.group.rotation.z = -Math.PI / 2 * 0.92 * easeOut(a.fallT);
        a.group.position.y = this.terrain.heightAt(a.pos.x, a.pos.z) + 0.16;
        continue;
      }
      const dx = playerPos.x - a.pos.x;
      const dz = playerPos.z - a.pos.z;
      const dist = Math.hypot(dx, dz);
      const playerSpeed = 0;
      a.timer -= dt;
      a.attackCd -= dt;
      a.soundTimer -= dt;

      // threat assessment
      let state = a.state;
      const isPredator = a.species.hostile;
      const fireFear = isPredator && nearFire && dist < 13;

      if (isPredator) {
        const aggressive = nightFactor > 0.35 || a.anger > 0;
        if (dist < 40 && aggressive && !fireFear) {
          state = dist < 2.3 ? 'attack' : 'chase';
        } else if (a.state === 'chase' && dist > 55) {
          state = 'wander';
          a.timer = 4;
        } else if (a.state !== 'flee' || a.timer < 0) {
          if (a.state === 'chase' || a.state === 'attack') state = 'wander';
        }
        if (a.health < a.maxHealth * 0.45 && !aggressive) state = 'flee';
        if (a.state === 'flee' && a.timer > 0) state = 'flee';
      } else {
        const fleeRange = a.kind === 'deer' ? 24 : 8;
        if (dist < fleeRange) state = 'flee';
        else if (a.state === 'flee' && dist > fleeRange * 1.6) {
          state = 'idle';
          a.timer = 3 + this.rng() * 5;
        }
        if (state !== 'flee' && a.timer <= 0) {
          state = a.state === 'idle' ? 'wander' : 'idle';
          a.timer = 2.5 + this.rng() * 6;
        }
      }
      if (state === 'attack' && dist > 2.7) state = 'chase';

      if (state !== a.state) {
        a.state = state;
        if (state === 'chase') a.timer = 0.01;
        if (state === 'flee') a.timer = a.kind === 'wolf' ? 2.5 : 1.6;
      }

      // steering
      let desired = null;
      let targetSpeed = 0;
      if (a.state === 'chase' || a.state === 'attack') {
        desired = Math.atan2(dx, dz);
        targetSpeed = a.state === 'attack' ? 0 : a.species.run;
        if (a.state === 'attack' && a.attackCd <= 0) {
          a.attackCd = 1.9;
          this.onAttackPlayer(Math.round(7 + this.rng() * 5), a);
          a.lunge = 1;
        }
      } else if (a.state === 'flee') {
        desired = Math.atan2(-dx, -dz) + Math.sin(this.time * 0.7 + a.legPhase) * 0.25;
        targetSpeed = a.species.run * (a.kind === 'deer' ? 0.92 : 0.8);
      } else if (a.state === 'wander') {
        if (a.wanderYaw === undefined || a.timer > 4) a.wanderYaw = this.rng() * Math.PI * 2;
        desired = a.wanderYaw;
        targetSpeed = a.species.walk;
        if (this.rng() < dt * 0.3) a.wanderYaw = this.rng() * Math.PI * 2;
      } else {
        targetSpeed = 0;
      }

      if (desired !== null) {
        let d = desired - a.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        a.yaw += d * Math.min(1, dt * (a.state === 'idle' ? 2 : 5));
      }
      a.speed += (targetSpeed - a.speed) * Math.min(1, dt * 3.4);

      if (a.speed > 0.02) {
        const nx = a.pos.x + Math.sin(a.yaw) * a.speed * dt;
        const nz = a.pos.z + Math.cos(a.yaw) * a.speed * dt;
        const nh = this.terrain.heightAt(nx, nz);
        const slope = this.terrain.slopeAt(nx, nz);
        if (nh > 1.15 && slope < 0.62 && Math.abs(nx) < 200 && Math.abs(nz) < 200) {
          a.pos.x = nx; a.pos.z = nz;
        } else {
          a.yaw += 1.7 + this.rng();
          a.wanderYaw = a.yaw;
        }
        const ground = this.terrain.heightAt(a.pos.x, a.pos.z);
        a.pos.y += (ground - a.pos.y) * Math.min(1, dt * 12);
        a.legPhase += dt * (3 + a.speed * 2.6);
      } else {
        const ground = this.terrain.heightAt(a.pos.x, a.pos.z);
        a.pos.y += (ground - a.pos.y) * Math.min(1, dt * 8);
      }

      a.group.position.copy(a.pos);
      a.group.rotation.y = a.yaw;
      if (a.lunge) {
        a.lunge = Math.max(0, a.lunge - dt * 4);
        a.group.position.z += Math.sin(a.lunge * Math.PI) * 0.25 * Math.cos(a.yaw);
        a.group.position.x += Math.sin(a.lunge * Math.PI) * 0.25 * Math.sin(a.yaw);
      }

      // animation
      const stride = Math.min(1, a.speed / 2.2);
      a.legs.forEach((leg, i) => {
        const phase = a.legPhase + (i === 0 || i === 3 ? 0 : Math.PI);
        leg.rotation.x = Math.sin(phase) * 0.55 * stride;
      });
      const bob = Math.abs(Math.sin(a.legPhase)) * 0.035 * stride;
      if (a.body) a.body.position.y = (a.kind === 'deer' ? 1.02 : a.kind === 'wolf' ? 0.72 : 0.2) + bob;
      // grazing / sniffing
      if (a.headGroup) {
        const graze = (a.state === 'idle' && !a.species.hostile) ? 1 : 0;
        a.idleHead += (graze - a.idleHead) * Math.min(1, dt * 2);
        a.headGroup.rotation.x = a.idleHead * 0.85 + Math.sin(this.time * 1.3 + a.legPhase) * 0.03;
        a.headGroup.rotation.z = a.state === 'chase' ? 0 : Math.sin(this.time * 0.7 + a.legPhase) * 0.04;
      }
      if (a.tail) a.tail.rotation.x = (a.kind === 'wolf' ? 1.05 : 1.9) + Math.sin(this.time * 4 + a.legPhase) * 0.15 * (a.state === 'idle' ? 1 : 0.3);

      if (a.soundTimer <= 0) {
        a.soundTimer = 12 + this.rng() * 25;
        if (dist < 45) this.onSound(a);
      }
    }

    // repopulate away from the player
    if (this.time % 1 < dt) {
      const deerCount = this.list.filter((a) => a.kind === 'deer' && !a.dead).length;
      const wolfCount = this.list.filter((a) => a.kind === 'wolf' && !a.dead).length;
      if (deerCount < 4) {
        for (let i = 0; i < 8; i++) {
          const ang = this.rng() * Math.PI * 2;
          const r = 90 + this.rng() * 80;
          if (this.spawn('deer', playerPos.x + Math.cos(ang) * r, playerPos.z + Math.sin(ang) * r, playerPos)) break;
        }
      }
      if (wolfCount < 2 && nightFactor > 0.4) {
        for (let i = 0; i < 8; i++) {
          const ang = this.rng() * Math.PI * 2;
          const r = 60 + this.rng() * 90;
          if (this.spawn('wolf', playerPos.x + Math.cos(ang) * r, playerPos.z + Math.sin(ang) * r, { x: playerPos.x, z: playerPos.z })) break;
        }
      }
    }
  }

  raycast(origin, dir, maxDist, pad = 0.35) {
    let best = null, bestT = Infinity;
    for (const a of this.list) {
      if (a.dead) continue;
      const cx = a.pos.x, cy = a.pos.y + a.species.height * 0.55, cz = a.pos.z;
      const ox = cx - origin.x, oy = cy - origin.y, oz = cz - origin.z;
      const t = ox * dir.x + oy * dir.y + oz * dir.z;
      if (t < 0.3 || t > maxDist) continue;
      const px = origin.x + dir.x * t, py = origin.y + dir.y * t, pz = origin.z + dir.z * t;
      const d = Math.hypot(px - cx, py - cy, pz - cz);
      if (d < a.species.radius * 0.75 + pad && t < bestT) {
        bestT = t;
        best = a;
      }
    }
    return best ? { animal: best, dist: bestT } : null;
  }

  nearestInCone(origin, dir, range, cosAngle = 0.55) {
    let best = null, bestD = Infinity;
    const ox = origin.x, oz = origin.z;
    for (const a of this.list) {
      if (a.dead) continue;
      const dx = a.pos.x - ox, dz = a.pos.z - oz;
      const dist = Math.hypot(dx, dz);
      if (dist > range + a.species.radius) continue;
      if (dist < 0.001) return a;
      const dot = (dx / dist) * dir.x + (dz / dist) * dir.z;
      if (dot < cosAngle) continue;
      if (dist < bestD) { bestD = dist; best = a; }
    }
    return best;
  }

  damage(animal, dmg, dir) {
    if (!animal || !animal.pos || animal.dead) return false;
    animal.health -= dmg;
    animal.anger = 12;
    if (animal.kind === 'wolf') animal.state = 'chase';
    else animal.state = 'flee';
    animal.timer = 2;
    if (animal.health <= 0) {
      animal.dead = true;
      animal.state = 'dead';
      animal.fallT = 0;
      animal.group.rotation.z = 0;
      animal.group.position.y = this.terrain.heightAt(animal.pos.x, animal.pos.z) + 0.16;
      this.onDeath(animal);
      return true;
    }
    // knockback-ish stagger
    animal.pos.x += dir.x * 0.12;
    animal.pos.z += dir.z * 0.12;
    return false;
  }

  remove(animal) {
    const i = this.list.indexOf(animal);
    if (i >= 0) this.list.splice(i, 1);
    if (animal.group.parent) animal.group.parent.remove(animal.group);
  }
}

function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
