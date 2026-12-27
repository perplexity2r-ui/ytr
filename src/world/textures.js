import * as THREE from 'three';
import { mulberry32, fbm2, valueNoise2, ridged2, clamp, smoothstep } from '../utils/noise.js';

function mkCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function noiseField(size, cells, octaves, seed, fn) {
  // small image scaled up: fast pseudo-noise, then detail is painted on top
  const c = mkCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm2((x / size) * cells, (y / size) * cells, { octaves, seed });
      const col = fn(n, x / size, y / size);
      const i = (y * size + x) * 4;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = col.length > 3 ? col[3] : 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function upscale(src, size) {
  const c = mkCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, size, size);
  return c;
}

function addGrain(canvas, strength = 12) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * strength;
    d[i] = clamp(d[i] + n, 0, 255);
    d[i + 1] = clamp(d[i + 1] + n, 0, 255);
    d[i + 2] = clamp(d[i + 2] + n * 0.9, 0, 255);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function heightToNormal(srcCanvas, strength = 2.2) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const sctx = srcCanvas.getContext('2d');
  const src = sctx.getImageData(0, 0, w, h).data;
  const out = mkCanvas(w, h);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const d = img.data;
  const lum = (x, y) => {
    const xi = ((x % w) + w) % w, yi = ((y % h) + h) % h;
    const i = (yi * w + xi) * 4;
    return (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (lum(x - 1, y) - lum(x + 1, y)) * strength;
      const dy = (lum(x, y - 1) - lum(x, y + 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      d[i] = ((dx / len) * 0.5 + 0.5) * 255;
      d[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      d[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function toTex(canvas, { srgb = true, repeat = 1, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function grassGround(size) {
  const base = noiseField(256, 11, 5, 1337, (n, u, v) => {
    const dry = fbm2(u * 26, v * 26, { octaves: 3, seed: 91 });
    const fine = valueNoise2(u * 190, v * 190, 17);
    const dark = [38, 48, 24], light = [84, 102, 46], straw = [122, 112, 62];
    const t = smoothstep(0.25, 0.8, n);
    let r = dark[0] + (light[0] - dark[0]) * t;
    let g = dark[1] + (light[1] - dark[1]) * t;
    let b = dark[2] + (light[2] - dark[2]) * t;
    const dm = smoothstep(0.58, 0.82, dry) * 0.7;
    r = r + (straw[0] - r) * dm; g = g + (straw[1] - g) * dm; b = b + (straw[2] - b) * dm;
    const f = (fine - 0.5) * 26;
    return [clamp(r + f, 0, 255), clamp(g + f, 0, 255), clamp(b + f * 0.8, 0, 255)];
  });
  const c = upscale(base, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(4242);
  // blades / tufts
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * size, y = rnd() * size;
    const len = 3 + rnd() * 11;
    const ang = -Math.PI / 2 + (rnd() - 0.5) * 1.1;
    const shade = 40 + rnd() * 90;
    ctx.strokeStyle = `rgba(${shade * 0.75 | 0},${shade | 0},${shade * 0.42 | 0},${0.25 + rnd() * 0.45})`;
    ctx.lineWidth = 0.7 + rnd() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.6, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  // dry leaf litter
  for (let i = 0; i < 550; i++) {
    const x = rnd() * size, y = rnd() * size;
    ctx.fillStyle = `rgba(${90 + rnd() * 50 | 0},${70 + rnd() * 35 | 0},${35 + rnd() * 20 | 0},${0.15 + rnd() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 1.5 + rnd() * 4, 0.8 + rnd() * 2, rnd() * 6.28, 0, 6.28);
    ctx.fill();
  }
  // tiny flowers
  for (let i = 0; i < 110; i++) {
    const x = rnd() * size, y = rnd() * size;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(238,232,190,.7)' : 'rgba(226,210,120,.55)';
    ctx.beginPath(); ctx.arc(x, y, 0.9 + rnd() * 1.2, 0, 6.28); ctx.fill();
  }
  // dry earth showing through
  for (let i = 0; i < 45; i++) {
    const x = rnd() * size, y = rnd() * size, r = 20 + rnd() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${84 + rnd() * 30 | 0},${70 + rnd() * 22 | 0},${44 + rnd() * 18 | 0},.5)`);
    g.addColorStop(1, 'rgba(84,70,44,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.fill();
  }
  // fine clumps
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * size, y = rnd() * size, len = 2 + rnd() * 7;
    ctx.strokeStyle = `rgba(${30 + rnd() * 50 | 0},${52 + rnd() * 70 | 0},${22 + rnd() * 30 | 0},${0.5 + rnd() * 0.4})`;
    ctx.lineWidth = 1 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 3, y - len);
    ctx.stroke();
  }
  addGrain(c, 20);
  return c;
}

function dirtGround(size) {
  const base = noiseField(256, 9, 5, 771, (n, u, v) => {
    const clods = fbm2(u * 42, v * 42, { octaves: 4, seed: 12 });
    const fine = valueNoise2(u * 210, v * 210, 5);
    const dark = [46, 37, 27], light = [104, 86, 64];
    const t = smoothstep(0.25, 0.8, n * 0.6 + clods * 0.4);
    let r = dark[0] + (light[0] - dark[0]) * t;
    let g = dark[1] + (light[1] - dark[1]) * t;
    let b = dark[2] + (light[2] - dark[2]) * t;
    const f = (fine - 0.5) * 22;
    return [clamp(r + f, 0, 255), clamp(g + f * 0.9, 0, 255), clamp(b + f * 0.75, 0, 255)];
  });
  const c = upscale(base, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(9981);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * size, y = rnd() * size, r = 1 + rnd() * 4.5;
    const l = 78 + rnd() * 55;
    ctx.fillStyle = `rgba(${l | 0},${l * 0.92 | 0},${l * 0.78 | 0},.55)`;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, rnd() * 6.28, 0, 6.28); ctx.fill();
    ctx.fillStyle = 'rgba(20,16,12,.35)';
    ctx.beginPath(); ctx.ellipse(x + 1, y + 1.5, r * 0.8, r * 0.5, 0, 0, 6.28); ctx.fill();
  }
  for (let i = 0; i < 220; i++) {
    ctx.strokeStyle = `rgba(28,22,16,${0.2 + rnd() * 0.3})`;
    ctx.lineWidth = 0.6 + rnd();
    ctx.beginPath();
    let x = rnd() * size, y = rnd() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 60; y += rnd() * 24; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  addGrain(c, 22);
  return c;
}

function rockSurface(size) {
  const base = noiseField(256, 8, 6, 2024, (n, u, v) => {
    const strata = Math.sin((v * 18 + fbm2(u * 3, v * 3, { octaves: 3, seed: 4 }) * 3) * 3.0) * 0.5 + 0.5;
    const r = ridged2(u * 9, v * 9, { octaves: 4, seed: 33 });
    const fine = valueNoise2(u * 240, v * 240, 9);
    let g = 72 + n * 62 + strata * 26 + r * 20 + (fine - 0.5) * 26;
    const lichen = smoothstep(0.62, 0.85, fbm2(u * 14, v * 14, { octaves: 3, seed: 61 }));
    let cr = g * 1.02, cg = g * 1.01, cb = g * 0.96;
    cr = cr + (92 - cr) * lichen * 0.45;
    cg = cg + (104 - cg) * lichen * 0.45;
    cb = cb + (70 - cb) * lichen * 0.45;
    return [clamp(cr, 0, 255), clamp(cg, 0, 255), clamp(cb, 0, 255)];
  });
  const c = upscale(base, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(313);
  for (let i = 0; i < 160; i++) {
    ctx.strokeStyle = `rgba(24,24,22,${0.25 + rnd() * 0.45})`;
    ctx.lineWidth = 0.6 + rnd() * 1.6;
    ctx.beginPath();
    let x = rnd() * size, y = rnd() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 90; y += (rnd() - 0.3) * 50; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * size, y = rnd() * size, r = 0.5 + rnd() * 2.2;
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.12)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.fill();
  }
  // mineral veins
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = `rgba(210,208,196,${0.05 + rnd() * 0.12})`;
    ctx.lineWidth = 1 + rnd() * 3;
    ctx.beginPath();
    let x = rnd() * size, y = rnd() * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 160; y += (rnd() - 0.5) * 90; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  addGrain(c, 18);
  return c;
}

function barkSurface(size, birch = false) {
  const rnd = mulberry32(birch ? 8181 : 5150);
  const c = mkCanvas(size, size);
  const ctx = c.getContext('2d');
  if (birch) ctx.fillStyle = '#d8d4c6'; else ctx.fillStyle = '#40352b';
  ctx.fillRect(0, 0, size, size);
  if (!birch) {
    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y += 2) {
        const n = fbm2((x / size) * 22, (y / size) * 3.5 + x * 0.002, { octaves: 4, seed: 7 });
        const n2 = fbm2((x / size) * 60, (y / size) * 9, { octaves: 3, seed: 23 });
        const groove = Math.pow(clamp(n * 0.7 + n2 * 0.5, 0, 1), 1.4);
        const v = 30 + groove * 92;
        ctx.fillStyle = `rgb(${v * 1.12 | 0},${v * 0.94 | 0},${v * 0.76 | 0})`;
        ctx.fillRect(x, y, 1, 2);
      }
    }
    for (let i = 0; i < 260; i++) {
      const x = rnd() * size;
      ctx.strokeStyle = `rgba(${18 + rnd() * 20 | 0},${14 + rnd() * 16 | 0},${10 + rnd() * 12 | 0},${0.4 + rnd() * 0.5})`;
      ctx.lineWidth = 0.8 + rnd() * 3;
      ctx.beginPath();
      let y = 0, xx = x;
      ctx.moveTo(xx, y);
      while (y < size) { y += 8 + rnd() * 26; xx += (rnd() - 0.5) * 5; ctx.lineTo(xx, y); }
      ctx.stroke();
    }
    // moss patch
    for (let i = 0; i < 60; i++) {
      const x = rnd() * size, y = size * (0.4 + rnd() * 0.6), r = 4 + rnd() * 14;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(74,92,46,.35)'); g.addColorStop(1, 'rgba(74,92,46,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.fill();
    }
  } else {
    for (let i = 0; i < 220; i++) {
      const y = rnd() * size, w = 8 + rnd() * 60, h = 2 + rnd() * 8;
      ctx.fillStyle = `rgba(${25 + rnd() * 30 | 0},${24 + rnd() * 26 | 0},${22 + rnd() * 20 | 0},${0.5 + rnd() * 0.45})`;
      ctx.beginPath(); ctx.ellipse(rnd() * size, y, w / 2, h / 2, (rnd() - 0.5) * 0.15, 0, 6.28); ctx.fill();
    }
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = `rgba(${180 + rnd() * 50 | 0},${176 + rnd() * 50 | 0},${164 + rnd() * 40 | 0},${0.15 + rnd() * 0.3})`;
      ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 3, 1 + rnd() * 4);
    }
  }
  addGrain(c, 16);
  return c;
}

function needleTexture(size) {
  const c = mkCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(6060);
  const wrapDraw = (fn) => { for (const ox of [-size, 0, size]) { ctx.save(); ctx.translate(ox, 0); fn(); ctx.restore(); } };

  // soft dark foliage mass so the silhouette reads solid, not skeletal
  for (let b = 0; b < 16; b++) {
    const cx = rnd() * size;
    const cy = size * (0.1 + rnd() * 0.8);
    const rx = size * (0.10 + rnd() * 0.13);
    const ry = size * (0.045 + rnd() * 0.06);
    wrapDraw(() => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      g.addColorStop(0, 'rgba(38,58,28,.94)');
      g.addColorStop(0.55, 'rgba(46,70,32,.82)');
      g.addColorStop(1, 'rgba(42,64,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, (rnd() - 0.5) * 0.5, 0, 6.28); ctx.fill();
    });
  }

  // main twigs with dense needles
  for (let b = 0; b < 26; b++) {
    const y0 = size * (0.05 + rnd() * 0.9);
    const x0 = -size * 0.08;
    const x1 = size * (0.7 + rnd() * 0.45);
    const y1 = y0 + (rnd() - 0.5) * size * 0.3;
    const bow = (rnd() - 0.5) * 60;
    wrapDraw(() => {
      ctx.strokeStyle = `rgba(${46 + rnd() * 20 | 0},${36 + rnd() * 14 | 0},${24 + rnd() * 10 | 0},.95)`;
      ctx.lineWidth = 1.2 + rnd() * 2.6;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) / 2, y0 + bow, x1, y1);
      ctx.stroke();
      const needles = 260 + rnd() * 200 | 0;
      for (let i = 0; i < needles; i++) {
        const t = Math.pow(rnd(), 0.85);
        const px = x0 + (x1 - x0) * t;
        const py = y0 + (y1 - y0) * t + bow * Math.sin(Math.PI * t) * 0.6 + (rnd() - 0.5) * 22;
        const ang = -0.35 + rnd() * 2.5 + t * 0.5;
        const len = 5 + rnd() * 13;
        const g = 62 + rnd() * 78;
        ctx.strokeStyle = `rgba(${g * 0.5 | 0},${g | 0},${g * 0.38 | 0},${0.7 + rnd() * 0.3})`;
        ctx.lineWidth = 0.9 + rnd() * 0.9;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len * 0.9);
        ctx.stroke();
        // short second needle forming a V
        if (rnd() > 0.6) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(ang + 0.7) * len * 0.7, py + Math.sin(ang + 0.7) * len * 0.7);
          ctx.stroke();
        }
      }
    });
  }
  return c;
}

function leafTexture(size) {
  const c = mkCanvas(size, size);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(306);
  const wrapDraw = (fn) => { for (const ox of [-size, 0, size]) { ctx.save(); ctx.translate(ox, 0); fn(); ctx.restore(); } };
  for (let cl = 0; cl < 18; cl++) {
    const cx = rnd() * size, cy = size * (0.15 + rnd() * 0.75);
    const rr = size * (0.1 + rnd() * 0.12);
    wrapDraw(() => {
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
      grad.addColorStop(0, 'rgba(34,52,26,.92)');
      grad.addColorStop(0.7, 'rgba(40,60,30,.75)');
      grad.addColorStop(1, 'rgba(40,60,30,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.8, 0, 0, 6.28); ctx.fill();
      for (let i = 0; i < 150; i++) {
        const a = rnd() * 6.28, r = Math.pow(rnd(), 0.55) * rr;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.85;
        const g = 46 + rnd() * 78;
        ctx.save();
        ctx.translate(x, y); ctx.rotate(rnd() * 6.28);
        ctx.fillStyle = `rgba(${g * 0.52 | 0},${g | 0},${g * 0.32 | 0},${0.75 + rnd() * 0.25})`;
        ctx.beginPath(); ctx.ellipse(0, 0, 2.5 + rnd() * 7, 1.2 + rnd() * 3.4, 0, 0, 6.28); ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(54,42,26,.85)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cx - rr * 1.1, cy); ctx.lineTo(cx + rr * 1.1, cy + 6); ctx.stroke();
    });
  }
  return c;
}

function furTexture(size, palette) {
  const c = mkCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(palette.seed || 12);
  const base = noiseField(128, 12, 4, palette.seed || 4, (n) => {
    const v = 40 + n * 110;
    return [v * 1.05, v * 0.98, v * 0.9];
  });
  ctx.globalAlpha = 0.5;
  ctx.drawImage(upscale(base, size), 0, 0);
  ctx.globalAlpha = 1;
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * size, y = rnd() * size;
    const len = 5 + rnd() * 20;
    const light = rnd() > 0.45;
    ctx.strokeStyle = light ? `rgba(${palette.light},${0.06 + rnd() * 0.16})` : `rgba(${palette.dark},${0.06 + rnd() * 0.2})`;
    ctx.lineWidth = 0.6 + rnd() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 3, y + len);
    ctx.stroke();
  }
  return c;
}

function radialSprite(size, stops, pow = 1) {
  const c = mkCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [p, col] of stops) g.addColorStop(p, col);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2, 0, 6.28); ctx.fill();
  return c;
}

export function createTextures(renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const T = {};
  const grassC = grassGround(1024);
  const dirtC = dirtGround(1024);
  const rockC = rockSurface(1024);
  const barkC = barkSurface(512, false);
  const birchC = barkSurface(512, true);

  T.grass = toTex(grassC, { aniso });
  T.grassNormal = toTex(heightToNormal(grassC, 2.0), { srgb: false, aniso });
  T.dirt = toTex(dirtC, { aniso });
  T.dirtNormal = toTex(heightToNormal(dirtC, 2.6), { srgb: false, aniso });
  T.rock = toTex(rockC, { aniso });
  T.rockNormal = toTex(heightToNormal(rockC, 3.4), { srgb: false, aniso });
  T.bark = toTex(barkC, { aniso });
  T.barkNormal = toTex(heightToNormal(barkC, 3.2), { srgb: false, aniso });
  T.birchBark = toTex(birchC, { aniso });
  T.birchBarkNormal = toTex(heightToNormal(birchC, 2.0), { srgb: false, aniso });

  T.needles = toTex(needleTexture(512), { aniso });
  T.leaves = toTex(leafTexture(512), { aniso });
  T.furBrown = toTex(furTexture(256, { base: '#6b5236', light: '190,160,120', dark: '40,28,18', seed: 3 }), { aniso: 4 });
  T.furGray = toTex(furTexture(256, { base: '#565650', light: '190,188,178', dark: '28,28,26', seed: 8 }), { aniso: 4 });
  T.furWhite = toTex(furTexture(256, { base: '#9a927f', light: '230,226,210', dark: '70,64,52', seed: 15 }), { aniso: 4 });

  T.smoke = toTex(radialSprite(128, [[0, 'rgba(190,190,185,.65)'], [0.45, 'rgba(140,140,135,.3)'], [1, 'rgba(120,120,115,0)']]), { srgb: false });
  T.flame = toTex(radialSprite(128, [[0, 'rgba(255,240,190,1)'], [0.25, 'rgba(255,180,70,.95)'], [0.55, 'rgba(230,90,20,.6)'], [1, 'rgba(120,30,0,0)']]), { srgb: false });
  T.glow = toTex(radialSprite(128, [[0, 'rgba(255,210,140,.9)'], [0.35, 'rgba(255,160,60,.35)'], [1, 'rgba(255,120,0,0)']]), { srgb: false });
  T.spark = toTex(radialSprite(64, [[0, 'rgba(255,230,170,1)'], [0.4, 'rgba(255,170,70,.5)'], [1, 'rgba(255,120,0,0)']]), { srgb: false });
  T.moonGlow = toTex(radialSprite(128, [[0, 'rgba(210,225,255,.55)'], [0.4, 'rgba(150,175,230,.15)'], [1, 'rgba(120,150,220,0)']]), { srgb: false });
  T.vignetteTex = null;
  return T;
}
