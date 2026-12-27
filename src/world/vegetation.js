import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, fbm2, clamp, smoothstep } from '../utils/noise.js';
import { WATER_Y, WORLD_SIZE } from './terrain.js';

const HALF = WORLD_SIZE / 2;

function jitterGeo(geo, amount, rng) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i,
      p.getX(i) + (rng() - 0.5) * amount,
      p.getY(i) + (rng() - 0.5) * amount,
      p.getZ(i) + (rng() - 0.5) * amount);
  }
  geo.computeVertexNormals();
  return geo;
}

function makePineGeometry(variant, T) {
  const rng = mulberry32(1000 + variant * 77);
  const height = 10.5 + rng() * 4.5 + variant * 1.2;
  const trunkParts = [];
  const trunk = new THREE.CylinderGeometry(0.10 + variant * 0.02, 0.30 + variant * 0.06, height * 0.92, 9, 4);
  trunk.translate(0, height * 0.46, 0);
  trunkParts.push(trunk);
  // root flare
  const flare = new THREE.CylinderGeometry(0.34 + variant * 0.05, 0.62 + variant * 0.1, 0.7, 9, 1);
  flare.translate(0, 0.35, 0);
  trunkParts.push(flare);
  const trunkGeo = BufferGeometryUtils.mergeGeometries(trunkParts);

  const foliageParts = [];
  const levels = 9 + variant;
  const baseR = 2.55 + variant * 0.3;
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1);
    const y = 1.85 + t * (height - 2.8);
    const r = baseR * Math.pow(1 - t, 0.8) + 0.22;
    const h = (2.7 - t * 0.9) * (1 + rng() * 0.18);
    const cone = new THREE.CylinderGeometry(r * 0.03, r, h, 12, 1, true);
    cone.translate(0, y, 0);
    cone.rotateY(rng() * Math.PI * 2);
    foliageParts.push(cone);
  }
  // a few side branch fans low down for silhouette
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.CylinderGeometry(0.02, baseR * 0.7, 1.8, 10, 1, true);
    const a = rng() * Math.PI * 2;
    cone.translate(0, 1.0, 0);
    cone.rotateZ(0.85 + rng() * 0.35);
    cone.rotateY(a);
    cone.translate(0, 2.0 + i * 0.5, 0);
    foliageParts.push(cone);
  }
  const foliageGeo = BufferGeometryUtils.mergeGeometries(foliageParts);
  const fp = foliageGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.001) continue;
    const n = Math.sin(i * 12.9898) * 43758.5453;
    const jitter = ((n - Math.floor(n)) - 0.5) * 0.34;
    fp.setXYZ(i, x + (x / r) * jitter, y + jitter * 0.4, z + (z / r) * jitter);
  }
  foliageGeo.computeVertexNormals();
  return { trunkGeo, foliageGeo, height };
}

function makeBirchGeometry(variant) {
  const rng = mulberry32(2000 + variant * 41);
  const height = 12 + rng() * 4;
  const trunkParts = [];
  const trunk = new THREE.CylinderGeometry(0.09, 0.20, height, 8, 4);
  trunk.translate(0, height / 2, 0);
  trunkParts.push(trunk);
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2;
    const up = 0.4 + rng() * 0.6;
    const br = new THREE.CylinderGeometry(0.01, 0.055, 2.2 + rng(), 5, 1);
    br.translate(0, 1.1, 0);
    br.rotateZ(0.9 + rng() * 0.4);
    br.rotateY(a);
    br.translate(0, height * (0.5 + up * 0.34), 0);
    trunkParts.push(br);
  }
  const trunkGeo = BufferGeometryUtils.mergeGeometries(trunkParts);

  const leafParts = [];
  const clusters = 10 + variant * 2;
  for (let i = 0; i < clusters; i++) {
    const a = (i / clusters) * Math.PI * 2 + rng() * 0.6;
    const rad = 1.2 + rng() * 2.0;
    const y = height * (0.52 + rng() * 0.44);
    const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad;
    for (let k = 0; k < 3; k++) {
      const s = 2.4 + rng() * 1.5;
      const plane = new THREE.PlaneGeometry(s, s * 0.85);
      plane.rotateX((rng() - 0.5) * 0.8);
      plane.rotateY((k / 3) * Math.PI + rng() * 0.5);
      plane.translate(cx, y + (rng() - 0.5) * 1.3, cz);
      leafParts.push(plane);
    }
  }
  // crown
  for (let k = 0; k < 2; k++) {
    const crown = new THREE.PlaneGeometry(4.6, 3.4);
    crown.rotateY(k * Math.PI / 2);
    crown.translate(0, height + 0.3, 0);
    leafParts.push(crown);
  }
  const foliageGeo = BufferGeometryUtils.mergeGeometries(leafParts);
  return { trunkGeo, foliageGeo, height };
}

function makeDeadTreeGeometry(variant) {
  const rng = mulberry32(3000 + variant * 23);
  const height = 6 + rng() * 5;
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.08, 0.28, height, 7, 3);
  trunk.translate(0, height / 2, 0);
  parts.push(trunk);
  for (let i = 0; i < 5; i++) {
    const len = 1.2 + rng() * 2.2;
    const br = new THREE.CylinderGeometry(0.015, 0.075, len, 5, 1);
    br.translate(0, len / 2, 0);
    br.rotateZ(0.7 + rng() * 0.8);
    br.rotateY(rng() * Math.PI * 2);
    br.translate(0, height * (0.35 + rng() * 0.55), 0);
    parts.push(br);
  }
  const geo = BufferGeometryUtils.mergeGeometries(parts);
  return { geo, height };
}

function windify(material, uniforms, strength = 0.055) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWind = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uWind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 iw = (modelMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0)).xyz;
        #else
          vec3 iw = (modelMatrix * vec4(0.0,0.0,0.0,1.0)).xyz;
        #endif
        float ph = uTime * 1.15 + iw.x * 0.55 + iw.z * 0.42;
        float amp = max(position.y - 0.4, 0.0) * uWind;
        transformed.x += sin(ph) * amp + sin(ph * 2.3 + 1.7) * amp * 0.35;
        transformed.z += cos(ph * 0.83 + 0.4) * amp * 0.7;`);
  };
  material.customProgramCacheKey = () => 'wind-' + strength.toFixed(3);
}

export class Vegetation {
  constructor(scene, terrain, textures, quality = 'medium', seed = 7) {
    this.scene = scene;
    this.terrain = terrain;
    this.T = textures;
    this.quality = quality;
    this.rng = mulberry32(seed);
    this.interactables = [];
    this.colliders = [];
    this.colliderGrid = new Map();
    this.windUniforms = { uTime: { value: 0 } };
    this.chunks = new Map();
    this.chunkSize = 150;
    this.time = 0;
    this._chunkTemplates = [];
  }

  cellKey(x, z) {
    return `${Math.floor(x / this.chunkSize)},${Math.floor(z / this.chunkSize)}`;
  }

  addCollider(x, z, r, type = 'tree') {
    const c = { x, z, r, type };
    this.colliders.push(c);
    const key = `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
    if (!this.colliderGrid.has(key)) this.colliderGrid.set(key, []);
    this.colliderGrid.get(key).push(c);
    return c;
  }

  build() {
    const T = this.T;
    this._buildMaterials();
    this._buildTrees();
    this._buildRocks();
    this._buildGroundCover();
    this._buildPickups();
    this._buildGrass();
    this._buildFireflies();
    this._buildAO();
  }

  _buildMaterials() {
    const T = this.T;
    this.matBark = new THREE.MeshStandardMaterial({ map: T.bark, normalMap: T.barkNormal, roughness: 0.92, metalness: 0 });
    this.matBark.map = T.bark.clone(); this.matBark.map.repeat.set(2, 3); this.matBark.map.needsUpdate = true;
    this.matBark.normalMap = T.barkNormal.clone(); this.matBark.normalMap.repeat.set(2, 3); this.matBark.normalMap.needsUpdate = true;

    this.matBirch = new THREE.MeshStandardMaterial({ map: T.birchBark, normalMap: T.birchBarkNormal, roughness: 0.85, metalness: 0 });
    const needles = T.needles.clone(); needles.wrapS = THREE.RepeatWrapping; needles.repeat.set(2.5, 1); needles.needsUpdate = true;
    this.matNeedles = new THREE.MeshStandardMaterial({
      map: needles, alphaTest: 0.22, side: THREE.DoubleSide, roughness: 0.82, metalness: 0,
      color: 0xe4ecd0, transparent: false,
    });
    windify(this.matNeedles, this.windUniforms, 0.05);

    const leaves = T.leaves.clone(); leaves.wrapS = THREE.RepeatWrapping; leaves.repeat.set(1.6, 1); leaves.needsUpdate = true;
    this.matLeaves = new THREE.MeshStandardMaterial({
      map: leaves, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, color: 0xc3cfa4,
    });
    windify(this.matLeaves, this.windUniforms, 0.06);

    this.matStone = new THREE.MeshStandardMaterial({ map: T.rock, color: 0xa8a49c, roughness: 0.95 });
    this.matFlint = new THREE.MeshStandardMaterial({ map: T.rock, color: 0x6a6e72, roughness: 0.42, metalness: 0.18 });
    this.matRock = new THREE.MeshStandardMaterial({
      map: T.rock, normalMap: T.rockNormal, roughness: 0.95, metalness: 0, color: 0x9d9d99,
    });
    this.matRock.map = T.rock.clone(); this.matRock.map.repeat.set(1.4, 1.4); this.matRock.map.needsUpdate = true;
    this.matRock.normalMap = T.rockNormal.clone(); this.matRock.normalMap.repeat.set(1.4, 1.4); this.matRock.normalMap.needsUpdate = true;
  }

  _addTreeInstance(variantKey, x, y, z, scale, rotY, type) {
    const key = this.cellKey(x, z);
    if (!this.chunks.has(key)) this.chunks.set(key, new Map());
    const cell = this.chunks.get(key);
    if (!cell.has(variantKey)) cell.set(variantKey, []);
    cell.get(variantKey).push({ x, y, z, scale, rotY, type });
  }

  _createTreeTemplates() {
    const templates = {};
    for (let v = 0; v < 3; v++) {
      const gift = makePineGeometry(v, this.T);
      templates[`pine${v}`] = { ...gift, trunkMat: this.matBark, foliageMat: this.matNeedles, kind: 'pine' };
    }
    for (let v = 0; v < 2; v++) {
      const g = makeBirchGeometry(v);
      templates[`birch${v}`] = { ...g, trunkMat: this.matBirch, foliageMat: this.matLeaves, kind: 'birch' };
    }
    for (let v = 0; v < 2; v++) {
      const g = makeDeadTreeGeometry(v);
      templates[`dead${v}`] = { geo: g.geo, height: g.height, trunkMat: this.matBark, foliageMat: null, kind: 'dead' };
    }
    this._templates = templates;
  }

  _buildTrees() {
    const terrain = this.terrain;
    this._createTreeTemplates();
    const rng = this.rng;
    const occupied = new Map();
    const minDist = 2.6;
    const isFree = (x, z) => {
      const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
      for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
        const arr = occupied.get(`${ix},${iz}`);
        if (!arr) continue;
        for (const p of arr) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < minDist * minDist) return false;
      }
      return true;
    };
    const occupy = (x, z) => {
      const key = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
      if (!occupied.has(key)) occupied.set(key, []);
      occupied.get(key).push([x, z]);
    };

    const targetPines = this.quality === 'low' ? 1100 : this.quality === 'high' ? 2600 : 1800;
    const targetBirch = this.quality === 'low' ? 240 : this.quality === 'high' ? 620 : 420;
    const targetDead = this.quality === 'low' ? 40 : this.quality === 'high' ? 110 : 70;

    let pines = 0, birches = 0, deads = 0, tries = 0;
    while ((pines < targetPines || birches < targetBirch || deads < targetDead) && tries < 90000) {
      tries++;
      const x = (rng() * 2 - 1) * (HALF - 12);
      const z = (rng() * 2 - 1) * (HALF - 12);
      const h = terrain.heightAt(x, z);
      if (h < WATER_Y + 0.6) continue;
      const slope = terrain.slopeAt(x, z);
      if (slope > 0.52) continue;
      // forest mask → clearings and meadows
      const forest = fbm2(x * 0.012, z * 0.012, { octaves: 4, seed: 404 });
      const isPine = fbm2(x * 0.02 + 5, z * 0.02, { octaves: 3, seed: 71 }) > 0.45;
      if (forest < 0.4 && rng() > 0.12) continue;
      // keep spawn clearing open (approx spawn at river bank)
      if (Math.hypot(x - 6, z - 8) < 9) continue;
      if (!isFree(x, z)) continue;

      const deadChance = 0.06;
      let type = 'pine';
      if (rng() < deadChance && deads < targetDead) type = 'dead';
      else if ((!isPine || rng() < 0.2) && birches < targetBirch) type = 'birch';
      else if (pines < targetPines) type = 'pine';
      else if (birches < targetBirch) type = 'birch';
      else continue;

      const variant = type === 'pine' ? Math.floor(rng() * 3) : type === 'birch' ? Math.floor(rng() * 2) : Math.floor(rng() * 2);
      const scale = type === 'dead' ? 0.8 + rng() * 0.5 : 0.82 + rng() * 0.55;
      const rotY = rng() * Math.PI * 2;
      const key = `${type}${variant}`;
      const tpl = this._templates[key];
      this._addTreeInstance(key, x, h, z, scale, rotY, type);
      occupy(x, z);
      if (type === 'pine') pines++;
      else if (type === 'birch') birches++;
      else deads++;

      if (type !== 'dead') {
        this.addCollider(x, z, (type === 'birch' ? 0.28 : 0.42) * scale, 'tree');
      } else {
        this.addCollider(x, z, 0.18, 'tree');
        if (rng() < 0.34) this._spawnDeadTreeInteractable(x, h, z, rng, scale);
      }
    }

    // instantiate per chunk / per template
    const dummy = new THREE.Object3D();
    let instancedTrees = 0;
    for (const [chunkKey, variants] of this.chunks) {
      for (const [vKey, list] of variants) {
        const tpl = this._templates[vKey];
        const trunkIM = new THREE.InstancedMesh(tpl.trunkGeo, tpl.trunkMat, list.length);
        let foliageIM = null;
        if (tpl.foliageGeo) foliageIM = new THREE.InstancedMesh(tpl.foliageGeo, tpl.foliageMat, list.length);
        list.forEach((t, i) => {
          dummy.position.set(t.x, t.y - 0.15, t.z);
          dummy.rotation.set(0, t.rotY, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          trunkIM.setMatrixAt(i, dummy.matrix);
          if (foliageIM) {
            foliageIM.setMatrixAt(i, dummy.matrix);
          }
        });
        trunkIM.castShadow = true;
        trunkIM.receiveShadow = true;
        trunkIM.frustumCulled = true;
        trunkIM.instanceMatrix.needsUpdate = true;
        this.scene.add(trunkIM);
        if (foliageIM) {
          foliageIM.castShadow = true;
          foliageIM.receiveShadow = true;
          foliageIM.frustumCulled = true;
          foliageIM.instanceMatrix.needsUpdate = true;
          const col = new THREE.Color();
          list.forEach((t, i) => {
            const v = 0.82 + this.rng() * 0.36;
            col.setRGB(v * (0.9 + this.rng() * 0.2), v, v * (0.85 + this.rng() * 0.2));
            foliageIM.setColorAt(i, col);
          });
          if (foliageIM.instanceColor) foliageIM.instanceColor.needsUpdate = true;
          this.scene.add(foliageIM);
        }
        instancedTrees += list.length;
      }
    }
    this.treeCount = instancedTrees;
  }

  _spawnDeadTreeInteractable(x, y, z, rng, scale) {
    const tpl = this._templates[`dead${Math.floor(rng() * 2)}`];
    const mesh = new THREE.Mesh(tpl.geo, this.matBark);
    mesh.position.set(x, y - 0.15, z);
    mesh.rotation.y = rng() * Math.PI * 2;
    mesh.rotation.z = (rng() - 0.5) * 0.12;
    mesh.scale.setScalar(scale);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.interactables.push({
      mesh, type: 'deadTree', label: 'Сломать сучья', key: 'E', radius: 2.6,
      weight: 1, data: { wood: 2 + Math.floor(rng() * 2) },
    });
  }

  _buildRocks() {
    const terrain = this.terrain;
    const rng = this.rng;
    const count = this.quality === 'low' ? 90 : this.quality === 'high' ? 240 : 160;
    const geos = [];
    for (let v = 0; v < 4; v++) {
      const g = new THREE.IcosahedronGeometry(1, 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i);
        const n = fbm2(nx * 1.7 + v * 9, nz * 1.7 + ny, { octaves: 3, seed: 55 + v });
        const s = 0.72 + n * 0.55;
        p.setXYZ(i, nx * s, ny * s * 0.72, nz * s);
      }
      g.computeVertexNormals();
      geos.push(g);
    }
    const meshes = [];
    const instanced = [];
    for (let v = 0; v < geos.length; v++) instanced[v] = { list: [], im: null };
    let tries = 0;
    while (meshes.length + instanced.reduce((a, b) => a + b.list.length, 0) < count && tries < 20000) {
      tries++;
      const x = (rng() * 2 - 1) * (HALF - 20);
      const z = (rng() * 2 - 1) * (HALF - 20);
      const h = terrain.heightAt(x, z);
      if (h < WATER_Y - 0.4) continue;
      if (Math.hypot(x - 6, z - 8) < 6) continue;
      const v = Math.floor(rng() * geos.length);
      const scale = (h < WATER_Y + 2.5 ? 0.35 : 0.45) + rng() * (h < WATER_Y + 2.5 ? 0.5 : 1.5);
      const item = { x, y: h, z, scale, rot: rng() * Math.PI * 2, v };
      if (scale > 1.1) {
        const mesh = new THREE.Mesh(geos[v], this.matRock);
        mesh.position.set(x, h - 0.15 * scale, z);
        mesh.scale.setScalar(scale);
        mesh.rotation.y = item.rot;
        mesh.castShadow = true; mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.addCollider(x, z, scale * 0.9, 'rock');
        meshes.push(mesh);
        this._spawnStonePickup(x + 0.8, h, z + 0.4, rng, 2);
      } else {
        instanced[v].list.push(item);
      }
    }
    const dummy = new THREE.Object3D();
    for (const group of instanced) {
      if (!group.list.length) continue;
      const im = new THREE.InstancedMesh(geos[group.list[0]?.v ?? 0], this.matRock, group.list.length);
      group.list.forEach((it, i) => {
        dummy.position.set(it.x, it.y - 0.12 * it.scale, it.z);
        dummy.rotation.set(0, it.rot, 0);
        dummy.scale.setScalar(it.scale);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.castShadow = true; im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      this.scene.add(im);
    }
  }

  _buildGroundCover() {
    const terrain = this.terrain;
    const rng = this.rng;
    // materials
    this.matBush = new THREE.MeshStandardMaterial({
      map: this.T.leaves, alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.9, color: 0x8fa06a,
    });
    windify(this.matBush, this.windUniforms, 0.03);
    this.matBerry = new THREE.MeshStandardMaterial({ color: 0x7a1622, roughness: 0.35, metalness: 0.05, emissive: 0x2a0508, emissiveIntensity: 0.4 });
    this.matMushStem = new THREE.MeshStandardMaterial({ color: 0xd6cdb6, roughness: 0.8 });
    this.matMushCap = new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.75 });
    this.matStick = new THREE.MeshStandardMaterial({ map: this.T.bark, color: 0xb9a58c, roughness: 0.95 });

    // bush template
    const bushParts = [];
    for (let i = 0; i < 4; i++) {
      const p = new THREE.PlaneGeometry(1.7, 1.4);
      p.rotateY((i / 4) * Math.PI + rng() * 0.3);
      p.rotateZ((rng() - 0.5) * 0.25);
      p.translate(0, 0.7, 0);
      bushParts.push(p);
    }
    const bushGeo = BufferGeometryUtils.mergeGeometries(bushParts);
    const berryGeo = new THREE.SphereGeometry(0.045, 6, 5);
    const berryOffsets = [];
    for (let i = 0; i < 14; i++) {
      berryOffsets.push(new THREE.Vector3((rng() - 0.5) * 1.5, 0.35 + rng() * 1.0, (rng() - 0.5) * 1.5));
    }
    this.berryGeo = berryGeo;

    let bushes = 0, tries = 0;
    while (bushes < 90 && tries < 8000) {
      tries++;
      const x = (rng() * 2 - 1) * 180;
      const z = (rng() * 2 - 1) * 180;
      const h = terrain.heightAt(x, z);
      if (h < WATER_Y + 0.8) continue;
      if (terrain.slopeAt(x, z) > 0.4) continue;
      if (Math.hypot(x - 6, z - 8) < 5) continue;
      if (fbm2(x * 0.03, z * 0.03, { octaves: 3, seed: 8 }) < 0.35) continue;
      const group = new THREE.Group();
      const bush = new THREE.Mesh(bushGeo, this.matBush);
      bush.castShadow = true; bush.receiveShadow = true;
      group.add(bush);
      const berryCount = 4 + Math.floor(rng() * 6);
      const berries = [];
      for (let i = 0; i < berryCount; i++) {
        const b = new THREE.Mesh(berryGeo, this.matBerry);
        b.position.copy(berryOffsets[i % berryOffsets.length]);
        group.add(b);
        berries.push(b);
      }
      group.position.set(x, h - 0.05, z);
      group.rotation.y = rng() * Math.PI * 2;
      const s = 0.8 + rng() * 0.5;
      group.scale.setScalar(s);
      this.scene.add(group);
      this.interactables.push({
        mesh: group, type: 'bush', label: 'Собрать ягоды', key: 'E', radius: 2.3,
        data: { berries: berryCount, berriesLeft: berryCount, regrow: 0, meshes: berries },
      });
      bushes++;
    }

    // mushrooms
    const stemGeo = new THREE.CylinderGeometry(0.018, 0.03, 0.14, 6);
    const capGeo = new THREE.SphereGeometry(0.075, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    let mush = 0; tries = 0;
    while (mush < 110 && tries < 12000) {
      tries++;
      const x = (rng() * 2 - 1) * 170, z = (rng() * 2 - 1) * 170;
      const h = terrain.heightAt(x, z);
      if (h < WATER_Y + 1 || terrain.slopeAt(x, z) > 0.45) continue;
      if (fbm2(x * 0.08, z * 0.08, { octaves: 3, seed: 22 }) < 0.42) continue;
      const g = new THREE.Group();
      const stem = new THREE.Mesh(stemGeo, this.matMushStem);
      stem.position.y = 0.07; stem.castShadow = true;
      const cap = new THREE.Mesh(capGeo, this.matMushCap);
      cap.position.y = 0.14; cap.castShadow = true;
      g.add(stem, cap);
      const s = 0.8 + rng() * 0.9;
      g.scale.setScalar(s);
      g.position.set(x, h, z);
      this.scene.add(g);
      this.interactables.push({
        mesh: g, type: 'mushroom', label: 'Срезать гриб', key: 'E', radius: 1.9,
        data: { poison: rng() < 0.34 },
      });
      mush++;
    }
  }

  _spawnStonePickup(x, y, z, rng, size = 1) {
    if (!this.matStone) return;
    const geo = this._stoneGeo || (this._stoneGeo = jitterGeo(new THREE.IcosahedronGeometry(0.14, 1), 0.05, mulberry32(4)));
    const mesh = new THREE.Mesh(geo, this.matStone);
    mesh.position.set(x, this.terrain.heightAt(x, z) + 0.04, z);
    mesh.scale.setScalar(size * (0.7 + rng() * 0.7));
    mesh.rotation.y = rng() * 6.28;
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.interactables.push({ mesh, type: 'stone', label: 'Подобрать камень', key: 'E', radius: 2.0 });
  }

  spawnFlint(x, z, rng = this.rng) {
    const geo = this._flintGeo || (this._flintGeo = (() => {
      const g = new THREE.DodecahedronGeometry(0.15, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setXYZ(i, p.getX(i) * (0.7 + rng() * 0.7), p.getY(i) * 0.55, p.getZ(i) * (0.7 + rng() * 0.7));
      }
      g.computeVertexNormals();
      return g;
    })());
    const mesh = new THREE.Mesh(geo, this.matFlint);
    mesh.position.set(x, this.terrain.heightAt(x, z) + 0.07, z);
    mesh.rotation.set(rng() * 6, rng() * 6, rng() * 6);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.interactables.push({ mesh, type: 'flint', label: 'Подобрать кремень', key: 'E', radius: 2.0 });
    return mesh;
  }

  spawnStarter(pos) {
    const rng = this.rng;
    const place = (r, ang) => {
      const x = pos.x + Math.cos(ang) * r;
      const z = pos.z + Math.sin(ang) * r;
      if (this.terrain.heightAt(x, z) < 1.2) return null;
      return { x, z };
    };
    for (let i = 0; i < 5; i++) {
      const p = place(1.6 + i * 0.7, i * 2.2 + 0.4);
      if (p) this._spawnStickPickup(p.x, 0, p.z, rng);
    }
    for (let i = 0; i < 3; i++) {
      const p = place(2.2 + i * 0.9, i * 1.9 + 2.8);
      if (p) this._spawnStonePickup(p.x, 0, p.z, rng, 1.1);
    }
    for (let i = 0; i < 2; i++) {
      const p = place(2.8 + i * 1.4, i * 3.1 + 1.3);
      if (p) this.spawnFlint(p.x, p.z, rng);
    }
    // a berry bush within sight of the spawn
    const bp = place(7, 0.8);
    if (bp && this.terrain.heightAt(bp.x, bp.z) > 1.4) {
      const bush = this.interactables.find((it) => it.type === 'bush');
      if (bush) {
        bush.mesh.position.set(bp.x, this.terrain.heightAt(bp.x, bp.z) - 0.05, bp.z);
      }
    }
  }

  _spawnStickPickup(x, y, z, rng) {
    const geo = this._stickGeo || (this._stickGeo = (() => {
      const g = new THREE.CylinderGeometry(0.025, 0.038, 1.1, 5, 1);
      g.rotateZ(Math.PI / 2);
      return jitterGeo(g, 0.06, mulberry32(9));
    })());
    const mesh = new THREE.Mesh(geo, this.matStick);
    mesh.position.set(x, this.terrain.heightAt(x, z) + 0.06, z);
    mesh.rotation.y = rng() * 6.28;
    mesh.rotation.z = (rng() - 0.5) * 0.25;
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.interactables.push({ mesh, type: 'stick', label: 'Подобрать хворост', key: 'E', radius: 2.0 });
  }

  _buildPickups() {
    const rng = this.rng;
    const terrain = this.terrain;
    for (let i = 0; i < 120; i++) {
      const x = (rng() * 2 - 1) * 150, z = (rng() * 2 - 1) * 150;
      if (terrain.heightAt(x, z) < WATER_Y + 0.4) continue;
      this._spawnStickPickup(x, 0, z, rng);
    }
    for (let i = 0; i < 70; i++) {
      const z = (rng() * 2 - 1) * 150;
      const x = 0;
      const rx = Math.sin(z * 0.011) * 27 + Math.sin(z * 0.027 + 1.7) * 11 + Math.sin(z * 0.062 + 0.3) * 3.5;
      const off = (rng() > 0.5 ? 1 : -1) * (7 + rng() * 12);
      const px = rx + off;
      if (terrain.heightAt(px, z) < WATER_Y + 0.1) continue;
      this._spawnStonePickup(px, 0, z, rng, 1.4);
    }
    // flint nodules on the gravel bars
    for (let i = 0; i < 46; i++) {
      const z = (rng() * 2 - 1) * 175;
      const rx = Math.sin(z * 0.011) * 27 + Math.sin(z * 0.027 + 1.7) * 11 + Math.sin(z * 0.062 + 0.3) * 3.5;
      const off = (rng() > 0.5 ? 1 : -1) * (6 + rng() * 14);
      const x = rx + off;
      const h = terrain.heightAt(x, z);
      if (h < WATER_Y + 0.2 || h > WATER_Y + 4) continue;
      this.spawnFlint(x, z, rng);
    }

    // fallen logs
    const logGeo = new THREE.CylinderGeometry(0.34, 0.4, 5.2, 8, 1);
    logGeo.rotateZ(Math.PI / 2);
    const logMat = this.matBark;
    for (let i = 0; i < 26; i++) {
      const x = (rng() * 2 - 1) * 160, z = (rng() * 2 - 1) * 160;
      const h = terrain.heightAt(x, z);
      if (h < WATER_Y + 0.8 || terrain.slopeAt(x, z) > 0.4) continue;
      const mesh = new THREE.Mesh(logGeo, logMat);
      mesh.position.set(x, h + 0.3, z);
      mesh.rotation.y = rng() * Math.PI;
      mesh.rotation.z = (rng() - 0.5) * 0.12;
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.addCollider(x, z, 0.6, 'log');
      this.interactables.push({
        mesh, type: 'log', label: 'Разобрать валежник', key: 'E', radius: 3.1,
        data: { wood: 3 },
      });
    }
  }

  _buildGrass() {
    const count = this.quality === 'low' ? 14000 : this.quality === 'high' ? 46000 : 28000;
    this.grassCount = count;
    this.grassRadius = 44;
    const bladeGeo = this._makeBladeGeometry();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.88, metalness: 0,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.windUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          uniform float uTime;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = uTime * 1.7 + (position.x + position.z) * 0.6 + transformed.y * 1.4;
          float amp = pow(clamp(transformed.y / 0.62, 0.0, 1.0), 1.6) * 0.085;
          transformed.x += sin(ph) * amp;
          transformed.z += cos(ph * 0.7) * amp * 0.7;`);
    };
    mat.customProgramCacheKey = () => 'grass-wind';
    const im = new THREE.InstancedMesh(bladeGeo, mat, count);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.castShadow = false;
    im.receiveShadow = true;
    im.frustumCulled = false;
    im.name = 'grass';
    this.scene.add(im);
    this.grass = im;
    this.grassMat = mat;
    this._grassPos = new THREE.Vector2(1e9, 1e9);
    this._bladeGeo = bladeGeo;
    const colors = new Float32Array(count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      c.setHSL(0.17 + this.rng() * 0.1, 0.26 + this.rng() * 0.22, 0.30 + this.rng() * 0.14);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    im.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    this.rebuildGrass(new THREE.Vector3(6, 0, 8), true);
  }

  _makeBladeGeometry() {
    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];
    const blades = 4;
    const rows = [0, 0.32, 0.65, 1];
    for (let b = 0; b < blades; b++) {
      const ang = (b / blades) * Math.PI * 2 + 0.4;
      const bx = Math.cos(ang) * 0.04;
      const bz = Math.sin(ang) * 0.04;
      const h = 0.24 + (b % 3) * 0.055;
      const lean = 0.1 + (b % 2) * 0.05;
      const width = 0.013;
      const base = positions.length / 3;
      for (let i = 0; i < rows.length; i++) {
        const t = rows[i];
        const y = t * h;
        const off = lean * Math.pow(t, 1.8);
        const x = bx + Math.cos(ang) * off;
        const z = bz + Math.sin(ang) * off;
        const w = width * (1 - t * 0.92);
        const px = Math.cos(ang + Math.PI / 2) * w;
        const pz = Math.sin(ang + Math.PI / 2) * w;
        positions.push(x - px, y, z - pz, x + px, y, z + pz);
        uvs.push(0, t, 1, t);
        const sh = 0.30 + t * 0.55;
        colors.push(sh, sh, sh, sh, sh, sh);
      }
      for (let i = 0; i < rows.length - 1; i++) {
        const a = base + i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  rebuildGrass(center, force = false) {
    if (!this.grass) return;
    if (!force && this._grassPos.distanceTo(new THREE.Vector2(center.x, center.z)) < 9) return;
    this._grassPos.set(center.x, center.z);
    const dummy = new THREE.Object3D();
    const r = this.grassRadius;
    const n = this.grassCount;
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const rad = Math.sqrt(this.rng()) * r;
      const x = center.x + Math.cos(a) * rad;
      const z = center.z + Math.sin(a) * rad;
      const h = this.terrain.heightAt(x, z);
      const slope = this.terrain.slopeAt(x, z);
      let s = 0.8 + this.rng() * 0.6;
      // grass grows in patches, not on stone or in water
      if (fbm2(x * 0.09, z * 0.09, { octaves: 3, seed: 771 }) < 0.36) s = 0;
      if (h < WATER_Y + 0.2 || slope > 0.5 || h > 30) s = 0;
      dummy.position.set(x, h - 0.01, z);
      dummy.rotation.set((this.rng() - 0.5) * 0.12, this.rng() * Math.PI * 2, (this.rng() - 0.5) * 0.12);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.grass.setMatrixAt(i, dummy.matrix);
    }
    this.grass.instanceMatrix.needsUpdate = true;
  }

  _buildFireflies() {
    const rng = this.rng;
    const count = 160;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = (rng() * 2 - 1) * 90, z = (rng() * 2 - 1) * 90;
      positions[i * 3] = x;
      positions[i * 3 + 1] = this.terrain.heightAt(x, z) + 0.6 + rng() * 1.8;
      positions[i * 3 + 2] = z;
      seeds[i] = rng() * 100;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */`
        attribute float aSeed;
        uniform float uTime;
        varying float vA;
        void main(){
          vec3 p = position;
          p.x += sin(uTime * 0.5 + aSeed) * 1.4;
          p.z += cos(uTime * 0.43 + aSeed * 1.7) * 1.4;
          p.y += sin(uTime * 0.8 + aSeed * 2.3) * 0.35;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = 190.0 / -mv.z;
          vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.0 + aSeed * 3.0), 3.0);
        }`,
      fragmentShader: /* glsl */`
        uniform float uOpacity;
        varying float vA;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vec3(0.85, 1.0, 0.5) * 1.8, a * vA * uOpacity);
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    this.scene.add(pts);
    this.fireflies = pts;
    this.fireflyMat = mat;
  }

  _buildAO() {
    // soft contact shadow discs under trees and rocks — grounds the scene
    const size = 128;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.45, 'rgba(0,0,0,0.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.75, toneMapped: false });
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const list = [];
    for (const [k, variants] of this.chunks) {
      for (const [, arr] of variants) {
        for (const t of arr) list.push(t);
      }
    }
    this.aoList = list;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const dummy = new THREE.Object3D();
    list.forEach((t, i) => {
      const s = (t.type === 'pine' ? 2.9 : 2.2) * t.scale;
      dummy.position.set(t.x, t.y + 0.05, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s, 1, s);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.frustumCulled = false;
    im.renderOrder = 2;
    im.instanceMatrix.needsUpdate = true;
    this.scene.add(im);
    this.aoMesh = im;
  }

  removeInteractable(item) {
    const i = this.interactables.indexOf(item);
    if (i >= 0) this.interactables.splice(i, 1);
    if (item.mesh && item.mesh.parent) item.mesh.parent.remove(item.mesh);
  }

  update(dt, playerPos, nightFactor, camera) {
    this.time += dt;
    this.windUniforms.uTime.value = this.time;
    this.grass && this.rebuildGrass(playerPos);
    if (this.fireflyMat) {
      this.fireflyMat.uniforms.uTime.value = this.time;
      this.fireflyMat.uniforms.uOpacity.value = smoothstep(0.35, 0.85, nightFactor || 0);
    }
    if (this.aoMesh) {
      this.aoMesh.visible = true;
    }
  }
}
