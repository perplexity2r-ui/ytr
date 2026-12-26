import * as THREE from 'three';

// ---------- Базовый рельеф мира ----------
function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Рельеф: мягкие холмы + глубокая расщелина вдоль x=12 + обрыв по краю мира.
export function baseHeight(x, z) {
  let h =
    2.0 * Math.sin(x * 0.07) * Math.cos(z * 0.06) +
    1.1 * Math.sin(x * 0.19 + 1.3) * Math.sin(z * 0.16 + 0.7);
  // расщелина (каньон), пересекающий карту
  const dc = Math.abs(x - 12);
  const tCanyon = 1 - smoothstep(4, 8, dc);
  if (tCanyon > 0) h = h * (1 - tCanyon) + (-30) * tCanyon;
  // край мира — провал в пустоту
  const r = Math.hypot(x, z);
  const tEdge = smoothstep(58, 68, r);
  if (tEdge > 0) h = h * (1 - tEdge) + (-85) * tEdge;
  return h;
}

// ---------- Сетка-текстура «координатной сетки» ----------
function makeGridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0b1020';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(34,211,238,0.16)';
  g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * 64 + 0.5, 0); g.lineTo(i * 64 + 0.5, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i * 64 + 0.5); g.lineTo(256, i * 64 + 0.5); g.stroke();
  }
  g.strokeStyle = 'rgba(34,211,238,0.75)';
  g.lineWidth = 2;
  g.strokeRect(1, 1, 254, 254);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(35, 35);
  tex.anisotropy = 4;
  return tex;
}

// ---------- Деформируемая поверхность (риманово многообразие) ----------
export class Terrain {
  constructor(scene, size = 140, seg = 150) {
    this.size = size;
    this.seg = seg;
    this.n = seg + 1;
    this.step = size / seg;
    this.half = size / 2;
    this.count = this.n * this.n;
    this.base = new Float32Array(this.count);
    this.h = new Float32Array(this.count);

    // геометрия сетки вручную (y обновляем из массива высот)
    const pos = new Float32Array(this.count * 3);
    const uv = new Float32Array(this.count * 2);
    const idx = new Uint32Array(seg * seg * 6);
    for (let j = 0; j < this.n; j++) {
      for (let i = 0; i < this.n; i++) {
        const k = j * this.n + i;
        const x = -this.half + i * this.step;
        const z = -this.half + j * this.step;
        pos[k * 3] = x;
        pos[k * 3 + 1] = 0;
        pos[k * 3 + 2] = z;
        uv[k * 2] = i / seg;
        uv[k * 2 + 1] = j / seg;
        this.base[k] = baseHeight(x, z);
      }
    }
    let p = 0;
    for (let j = 0; j < seg; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * this.n + i;
        const b = (j + 1) * this.n + i;
        const c = (j + 1) * this.n + i + 1;
        const d = j * this.n + i + 1;
        idx[p++] = a; idx[p++] = b; idx[p++] = d;
        idx[p++] = b; idx[p++] = c; idx[p++] = d;
      }
    }
    this.h.set(this.base);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo = geo;
    this.updateMesh(true);

    const gridTex = makeGridTexture();
    const mat = new THREE.MeshStandardMaterial({
      map: gridTex,
      emissive: new THREE.Color(0x0e7490),
      emissiveMap: gridTex,
      emissiveIntensity: 0.55,
      roughness: 0.92,
      metalness: 0.0,
      color: 0x9fb6d8,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  iOf(x) { return (x + this.half) / this.step; }

  // билинейная интерполяция высоты
  sampleHeight(x, z) {
    let fx = (x + this.half) / this.step;
    let fz = (z + this.half) / this.step;
    fx = Math.min(this.seg - 1e-4, Math.max(0, fx));
    fz = Math.min(this.seg - 1e-4, Math.max(0, fz));
    const i = Math.floor(fx), j = Math.floor(fz);
    const tx = fx - i, tz = fz - j;
    const n = this.n;
    const h00 = this.h[j * n + i];
    const h10 = this.h[j * n + i + 1];
    const h01 = this.h[(j + 1) * n + i];
    const h11 = this.h[(j + 1) * n + i + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  // «искривление пространства»: гауссов « бугор» вокруг точки
  deform(cx, cz, radius, amount) {
    const r2 = 2 * radius * radius;
    const i0 = Math.max(0, Math.floor(this.iOf(cx - radius)));
    const i1 = Math.min(this.seg, Math.ceil(this.iOf(cx + radius)));
    const j0 = Math.max(0, Math.floor(this.iOf(cz - radius)));
    const j1 = Math.min(this.seg, Math.ceil(this.iOf(cz + radius)));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = -this.half + i * this.step;
        const z = -this.half + j * this.step;
        const dx = x - cx, dz = z - cz;
        const k = j * this.n + i;
        this.h[k] += amount * Math.exp(-(dx * dx + dz * dz) / r2);
        if (this.h[k] > 22) this.h[k] = 22;
        if (this.h[k] < -90) this.h[k] = -90;
      }
    }
    this.updateMesh(false);
  }

  updateMesh(recomputeNormals) {
    const pos = this.geo.attributes.position;
    for (let k = 0; k < this.count; k++) pos.array[k * 3 + 1] = this.h[k];
    pos.needsUpdate = true;
    if (recomputeNormals) this.geo.computeVertexNormals();
  }

  // пересечение луча с поверхностью (марш + уточнение делением отрезка)
  raycast(origin, dir, maxDist) {
    const step = 0.4;
    let prevT = 0;
    let prevAbove = origin.y - this.sampleHeight(origin.x, origin.z);
    if (prevAbove <= 0) return { x: origin.x, y: this.sampleHeight(origin.x, origin.z), z: origin.z, t: 0 };
    for (let t = step; t <= maxDist; t += step) {
      const x = origin.x + dir.x * t;
      const y = origin.y + dir.y * t;
      const z = origin.z + dir.z * t;
      const above = y - this.sampleHeight(x, z);
      if (above <= 0) {
        // уточняем между prevT и t
        let lo = prevT, hi = t;
        for (let i = 0; i < 10; i++) {
          const mid = (lo + hi) / 2;
          const mx = origin.x + dir.x * mid;
          const my = origin.y + dir.y * mid;
          const mz = origin.z + dir.z * mid;
          if (my - this.sampleHeight(mx, mz) <= 0) hi = mid; else lo = mid;
        }
        const tt = (lo + hi) / 2;
        return {
          x: origin.x + dir.x * tt,
          y: this.sampleHeight(origin.x + dir.x * tt, origin.z + dir.z * tt),
          z: origin.z + dir.z * tt,
          t: tt,
        };
      }
      prevT = t; prevAbove = above;
    }
    return null;
  }

  // дискретная гауссова кривизна в точке: K = (2π − Σ углов) / A
  curvatureAt(x, z) {
    const i = Math.round(this.iOf(x));
    const j = Math.round(this.iOf(z));
    if (i < 1 || j < 1 || i >= this.seg || j >= this.seg) return 0;
    const n = this.n;
    const P = (ii, jj) => {
      const k = jj * n + ii;
      return {
        x: -this.half + ii * this.step,
        y: this.h[k],
        z: -this.half + jj * this.step,
      };
    };
    const v = P(i, j);
    const tris = [
      [P(i, j + 1), P(i + 1, j)],
      [P(i - 1, j + 1), P(i - 1, j)],
      [P(i, j + 1), P(i - 1, j + 1)],
      [P(i - 1, j), P(i, j - 1)],
      [P(i + 1, j), P(i, j - 1)],
      [P(i + 1, j - 1), P(i + 1, j)],
    ];
    let angleSum = 0, areaSum = 0;
    for (const [a, b] of tris) {
      const vax = a.x - v.x, vay = a.y - v.y, vaz = a.z - v.z;
      const vbx = b.x - v.x, vby = b.y - v.y, vbz = b.z - v.z;
      const la = Math.hypot(vax, vay, vaz);
      const lb = Math.hypot(vbx, vby, vbz);
      if (la < 1e-9 || lb < 1e-9) continue;
      const dot = (vax * vbx + vay * vby + vaz * vbz) / (la * lb);
      angleSum += Math.acos(Math.min(1, Math.max(-1, dot)));
      // площадь треугольника = половина модуля векторного произведения
      const cx = vay * vbz - vaz * vby;
      const cy = vaz * vbx - vax * vbz;
      const cz = vax * vby - vay * vbx;
      areaSum += 0.5 * Math.hypot(cx, cy, cz);
    }
    const mixedArea = areaSum / 3;
    if (mixedArea < 1e-9) return 0;
    return (2 * Math.PI - angleSum) / mixedArea;
  }

  reset() {
    this.h.set(this.base);
    this.updateMesh(true);
  }
}
