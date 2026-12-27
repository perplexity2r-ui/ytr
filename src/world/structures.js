import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../utils/noise.js';

export class Structures {
  constructor(scene, terrain, textures) {
    this.scene = scene;
    this.terrain = terrain;
    this.T = textures;
    this.list = [];
    this.rng = mulberry32(555);
    this._initMaterials();
  }

  _initMaterials() {
    const T = this.T;
    this.matWood = new THREE.MeshStandardMaterial({ map: T.bark, color: 0xb08f68, roughness: 0.92 });
    this.matChar = new THREE.MeshStandardMaterial({ map: T.bark, color: 0x3a2f26, roughness: 0.98 });
    this.matAsh = new THREE.MeshStandardMaterial({ color: 0x2e2c28, roughness: 1.0 });
    this.matStone = new THREE.MeshStandardMaterial({ map: T.rock, color: 0x9a968e, roughness: 0.95 });
    this.matRoof = new THREE.MeshStandardMaterial({
      map: T.needles, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, color: 0x8e9c74,
    });
    this.matFlame = new THREE.MeshBasicMaterial({
      map: T.flame, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.9, toneMapped: false,
    });
    this.matGlow = new THREE.SpriteMaterial({
      map: T.glow, color: 0xffa054, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.38, toneMapped: false,
    });
    this.matSmokePts = new THREE.PointsMaterial({
      map: T.smoke, size: 1.7, transparent: true, depthWrite: false, opacity: 0.32, sizeAttenuation: true, color: 0x9a9a95,
    });
    this.matEmber = new THREE.PointsMaterial({
      map: T.spark, size: 0.11, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9, sizeAttenuation: true, color: 0xffa040, toneMapped: false,
    });
    this._fireGeoCache = null;
  }

  _flamePlane() {
    if (!this._fireGeoCache) {
      const g = new THREE.PlaneGeometry(1, 1);
      g.translate(0, 0.5, 0);
      this._fireGeoCache = g;
    }
    return this._fireGeoCache;
  }

  createCampfire(x, y, z) {
    const rng = this.rng;
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const ash = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24), this.matAsh);
    ash.rotation.x = -Math.PI / 2;
    ash.position.y = 0.02;
    ash.receiveShadow = true;
    group.add(ash);

    // stone ring
    const stoneGeo = new THREE.IcosahedronGeometry(0.19, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rng() * 0.2;
      const s = new THREE.Mesh(stoneGeo, this.matStone);
      s.position.set(Math.cos(a) * 0.95, 0.09, Math.sin(a) * 0.95);
      s.scale.set(0.8 + rng() * 0.6, 0.5 + rng() * 0.4, 0.8 + rng() * 0.6);
      s.rotation.set(rng(), rng() * 6, rng());
      s.castShadow = true; s.receiveShadow = true;
      group.add(s);
    }

    // logs
    const logGeo = new THREE.CylinderGeometry(0.075, 0.09, 1.25, 6);
    logGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(logGeo, this.matChar);
      log.position.y = 0.1 + i * 0.02;
      log.rotation.y = (i / 4) * Math.PI + rng() * 0.2;
      log.rotation.z = 0.12;
      log.castShadow = true;
      group.add(log);
    }

    // flames
    const flames = [];
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(this._flamePlane(), this.matFlame.clone());
      f.position.set((rng() - 0.5) * 0.18, 0.12, (rng() - 0.5) * 0.18);
      f.scale.set(0.55 + rng() * 0.3, 0.9 + rng() * 0.5, 1);
      f.rotation.y = (i / 3) * Math.PI;
      group.add(f);
      flames.push(f);
    }
    const glow = new THREE.Sprite(this.matGlow.clone());
    glow.position.y = 0.45;
    glow.scale.set(4.5, 4.5, 1);
    group.add(glow);

    const light = new THREE.PointLight(0xff9a4a, 0, 24, 2);
    light.position.set(0, 0.9, 0);
    light.castShadow = false;
    group.add(light);

    // smoke & embers
    const smokeCount = 26;
    const smGeo = new THREE.BufferGeometry();
    const smPos = new Float32Array(smokeCount * 3);
    const smData = [];
    for (let i = 0; i < smokeCount; i++) {
      smData.push({ t: rng(), speed: 0.35 + rng() * 0.4, drift: (rng() - 0.5) * 0.25, phase: rng() * 6.28 });
      smPos[i * 3] = 0; smPos[i * 3 + 1] = 0.5; smPos[i * 3 + 2] = 0;
    }
    smGeo.setAttribute('position', new THREE.BufferAttribute(smPos, 3));
    const smoke = new THREE.Points(smGeo, this.matSmokePts.clone());
    smoke.frustumCulled = false;
    group.add(smoke);

    const emberCount = 14;
    const emGeo = new THREE.BufferGeometry();
    const emPos = new Float32Array(emberCount * 3);
    const emData = [];
    for (let i = 0; i < emberCount; i++) {
      emData.push({ t: rng(), speed: 0.5 + rng() * 0.8, ox: (rng() - 0.5) * 0.3, oz: (rng() - 0.5) * 0.3 });
    }
    emGeo.setAttribute('position', new THREE.BufferAttribute(emPos, 3));
    const embers = new THREE.Points(emGeo, this.matEmber.clone());
    embers.frustumCulled = false;
    group.add(embers);

    this.scene.add(group);
    const fire = {
      kind: 'fire', group, light, flames, glow, smoke, embers, smData, emData,
      fuel: 0.55, burning: false, age: 0, radius: 18,
    };
    this._setFireVisual(fire, 0.2);
    this.list.push(fire);
    return fire;
  }

  ignite(fire, fuel = 0.6) {
    fire.burning = true;
    fire.fuel = Math.min(1, fire.fuel + fuel);
    fire.age = 0;
    this.flash(fire);
  }

  flash(fire) {
    fire._flash = 1;
  }

  addFuel(fire, amount) {
    fire.fuel = Math.min(1.8, fire.fuel + amount);
    if (!fire.burning) this.ignite(fire, 0);
    this.flash(fire);
  }

  _setFireVisual(fire, scale) {
    const k = Math.max(0, scale);
    fire.light.intensity = 34 * k;
    fire.light.distance = 26;
    fire.flames.forEach((f, i) => {
      f.visible = k > 0.02;
      f.material.opacity = Math.min(0.82, k * 0.78);
      f.scale.y = (0.6 + i * 0.1) * (0.45 + k * 0.8);
    });
    fire.glow.material.opacity = 0.32 * k;
    fire.glow.scale.setScalar(3.4 + k * 2.2);
    fire.smoke.visible = k > 0.05;
    fire.smoke.material.opacity = 0.3 * Math.min(1, k * 1.5);
    fire.embers.material.opacity = Math.min(1, k * 1.4);
  }

  createShelter(x, y, z, rot = 0) {
    const rng = this.rng;
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rot;

    const poleGeo = new THREE.CylinderGeometry(0.045, 0.06, 2.3, 6);
    const poleL = new THREE.Mesh(poleGeo, this.matWood);
    poleL.position.set(-1.05, 1.0, 0.4);
    poleL.rotation.x = 0.25;
    const poleR = new THREE.Mesh(poleGeo, this.matWood);
    poleR.position.set(1.05, 1.0, 0.4);
    poleR.rotation.x = 0.25;
    group.add(poleL, poleR);

    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.5, 6), this.matWood);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, 1.85, 0.05);
    group.add(ridge);

    const ribGeo = new THREE.CylinderGeometry(0.03, 0.045, 2.4, 5);
    for (let i = 0; i < 7; i++) {
      const rib = new THREE.Mesh(ribGeo, this.matWood);
      rib.position.set(-1.1 + (i / 6) * 2.2, 0.95, -0.75);
      rib.rotation.x = -0.55;
      group.add(rib);
    }

    // roof thatch from needle planes
    const roofParts = [];
    for (let i = 0; i < 5; i++) {
      const w = 2.5, h = 2.1;
      const p = new THREE.PlaneGeometry(w, h);
      p.rotateX(-1.05);
      p.translate(0, 1.35, -0.6 + i * 0.02);
      p.rotateY((rng() - 0.5) * 0.06);
      roofParts.push(p);
    }
    const roof = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(roofParts), this.matRoof);
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    // bedding
    const bedGeo = new THREE.PlaneGeometry(1.8, 2.2);
    bedGeo.rotateX(-Math.PI / 2);
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x5d5232, roughness: 1, map: this.T.grass });
    const bed = new THREE.Mesh(bedGeo, bedMat);
    bed.position.set(0, 0.04, -0.1);
    bed.receiveShadow = true;
    group.add(bed);

    group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(group);
    const shelter = { kind: 'shelter', group, radius: 3.2 };
    this.list.push(shelter);
    return shelter;
  }

  update(dt, playerPos, windX = 0.3) {
    for (const f of this.list) {
      if (f.kind !== 'fire') continue;
      f.age += dt;
      if (f.burning) {
        f.fuel -= dt * 0.0022; // ~7.5 min of burn per full load
        if (f.fuel <= 0) {
          f.fuel = 0;
          f.burning = false;
        }
      }
      const flicker = 0.82 + Math.sin(f.age * 11.3) * 0.08 + Math.sin(f.age * 23.7 + 1.3) * 0.05 + (Math.random() - 0.5) * 0.06;
      const target = f.burning ? (0.55 + Math.min(0.55, f.fuel * 0.8)) * flicker : 0.05;
      f._vis = (f._vis ?? 0.3) + (target - (f._vis ?? 0.3)) * Math.min(1, dt * 6);
      this._setFireVisual(f, f._vis);
      if (f._flash) {
        f._flash = Math.max(0, f._flash - dt * 2);
      }
      // animate flames
      f.flames.forEach((fl, i) => {
        fl.rotation.y += dt * (0.6 + i * 0.2);
        const s = 0.85 + Math.sin(f.age * 9 + i * 2.1) * 0.16;
        fl.scale.x = (0.5 + i * 0.1) * s;
        fl.scale.y = (0.8 + i * 0.16) * s * (0.6 + f._vis * 0.8);
      });
      if (f.light) {
        f.light.intensity = 38 * f._vis * (0.86 + Math.sin(f.age * 17) * 0.09 + Math.random() * 0.05);
        f.light.position.x = Math.sin(f.age * 3.1) * 0.07;
        f.light.position.z = Math.cos(f.age * 2.3) * 0.07;
      }
      // smoke
      const smPos = f.smoke.geometry.attributes.position;
      f.smData.forEach((p, i) => {
        p.t += dt * p.speed * 0.55;
        if (p.t > 1) p.t -= 1;
        const rise = p.t * 5.5;
        smPos.setXYZ(i,
          p.ox ?? Math.sin(p.phase + f.age * 0.6) * 0.25 + windX * rise * 0.55,
          0.5 + rise,
          (p.oz ?? Math.cos(p.phase + f.age * 0.5) * 0.25) + windX * rise * 0.2
        );
      });
      smPos.needsUpdate = true;
      if (f.smoke.material) f.smoke.material.opacity = 0.30 * f._vis;
      // embers
      const emPos = f.embers.geometry.attributes.position;
      f.emData.forEach((p, i) => {
        p.t += dt * p.speed * 0.8;
        if (p.t > 1) p.t -= 1;
        emPos.setXYZ(i, p.ox * 0.7 + Math.sin(f.age * 3 + i) * 0.12, 0.3 + p.t * 2.2, p.oz * 0.7 + Math.cos(f.age * 2.4 + i) * 0.12);
      });
      emPos.needsUpdate = true;
    }
  }

  nearestFire(pos) {
    let best = null, bestD = Infinity;
    for (const f of this.list) {
      if (f.kind !== 'fire' || !f.burning) continue;
      const d = f.group.position.distanceTo(pos);
      if (d < bestD) { bestD = d; best = f; }
    }
    return { fire: best, dist: bestD };
  }

  nearAnyFire(pos, radius = 6) {
    for (const f of this.list) {
      if (f.kind !== 'fire' || !f.burning) continue;
      if (f.group.position.distanceTo(pos) < radius) return true;
    }
    return false;
  }
}
