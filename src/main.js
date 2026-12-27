import { VERT_SRC, FRAG_SRC } from './shaders.js';

// ---------------------------------------------------------------------------
//  Описание сцен: камера, палитра, математика
// ---------------------------------------------------------------------------

const SCENES = [
  {
    name: 'Гироид',
    formula: 'sin x·cos y + sin y·cos z + sin z·cos x = 0',
    desc: 'Трижды периодическая минимальная поверхность: средняя кривизна равна нулю в каждой точке. Бесконечная сеть седловых перевалов и тоннелей — одна формула вместо миллиардов полигонов.',
    meta: 'TPMS · род ∞ · площадь бесконечна · без самопересечений',
    dist: 6.4,
    oy: -0.16,
    theta: 0.90, phi: 0.24,
    accent: '#ffb03a'
  },
  {
    name: 'Алмаз Шварца',
    formula: 'sin x·sin y·sin z + sin x·cos y·cos z + cos x·sin y·cos z + cos x·cos y·sin z = 0',
    desc: 'D-поверхность Шварца: куб распадается на два взаимопроникающих лабиринта из тетраподов. Одна из первых минимальных поверхностей, найденных в XIX веке, и до сих пор одна из самых загадочных.',
    meta: 'TPMS · две взаимопроникающие компоненты · без самопересечений',
    dist: 6.4,
    oy: -0.14,
    theta: 0.90, phi: 0.24,
    accent: '#4aa8ff'
  },
  {
    name: 'Бутылка Клейна',
    formula: '(x²+y²+z²+2y−1)·((x²+y²+z²−2y−1)²−8z²) + 16xz·(x²+y²+z²−2y−1) = 0',
    desc: 'Односторонняя неориентируемая поверхность без края. Понятия «внутри» и «снаружи» для неё не существуют: пройдя по поверхности, вы вернётесь с другой её стороны.',
    meta: 'полином 6-й степени · эйлерова характеристика 0 · неориентируема',
    dist: 4.5,
    oy: 0.10,
    theta: 0.90, phi: 0.12,
    accent: '#ff3f7a'
  },
  {
    name: 'Губка Менгера',
    formula: 'M₄: каждая итерация выбрасывает 7 из 27 подкубов',
    desc: 'Фрактал нулевого объёма и бесконечной площади. Здесь четыре уровня — 160 000 отдельных тел; на пятом их 3 200 000, на десятом — 10²⁵, а пустота всё равно занимает почти всё.',
    meta: '20⁴ = 160 000 кубов · размерность log 20 / log 3 ≈ 2.7268',
    dist: 6.6,
    oy: -0.18,
    theta: 0.90, phi: 0.24,
    accent: '#2ff2b8'
  },
  {
    name: 'Мандельбульб',
    formula: 'z ← z⁸ + c,  z ∈ ℝ³,  |z| → ∞',
    desc: 'Трёхмерный аналог множества Мандельброта. Граница имеет бесконечную сложность: сколько ни приближай камеру, всякий раз появляются новые бугры, иглы и впадины.',
    meta: 'степень 8 · граница бесконечной сложности · фрактал',
    dist: 3.15,
    oy: -0.02,
    theta: 0.90, phi: 0.24,
    accent: '#a95cff'
  }
];

// ---------------------------------------------------------------------------
//  WebGL
// ---------------------------------------------------------------------------

const canvas = document.getElementById('gl');
const fallback = document.getElementById('fallback');

function fail(message) {
  fallback.hidden = false;
  fallback.innerHTML = `<div class="card"><h3>Нужен WebGL2</h3><p>${message}</p></div>`;
}

const gl = canvas.getContext('webgl2', {
  antialias: false,
  alpha: false,
  depth: false,
  stencil: false,
  powerPreference: 'high-performance'
});

if (!gl) {
  fail('Браузер не дал контекст WebGL2 — геометрия считается прямо на видеокарте, без него никак.');
  throw new Error('WebGL2 unavailable');
}

function compile(type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    console.error(log, src);
    fail(`Ошибка компиляции шейдера:<br><code>${log}</code>`);
    throw new Error('shader compile failed: ' + log);
  }
  return sh;
}

const program = gl.createProgram();
gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT_SRC));
gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
gl.linkProgram(program);
if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
  const log = gl.getProgramInfoLog(program);
  fail(`Ошибка линковки программы:<br><code>${log}</code>`);
  throw new Error('program link failed: ' + log);
}
gl.useProgram(program);

// полноэкранный треугольник
const vao = gl.createVertexArray();
gl.bindVertexArray(vao);
const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
const aPos = gl.getAttribLocation(program, 'aPos');
gl.enableVertexAttribArray(aPos);
gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

const U = {};
for (const name of ['uRes', 'uTime', 'uEye', 'uCam', 'uScene', 'uFade', 'uExposure', 'uOffset']) {
  U[name] = gl.getUniformLocation(program, name);
}

// ---------------------------------------------------------------------------
//  Состояние камеры
// ---------------------------------------------------------------------------

const state = {
  scene: 0,
  theta: 0.9,
  phi: 0.24,
  zoom: 1,
  autoRotate: true,
  lastInput: -10,
  fade: 0,
  radius: SCENES[0].dist,
  cam: null
};

// ---------------------------------------------------------------------------
//  Разрешение и адаптивное качество
// ---------------------------------------------------------------------------

let quality = 0.9;          // множитель внутреннего буфера
let nearest = 0.9;
const DPR = () => Math.min(window.devicePixelRatio || 1, 2);

function resize() {
  const w = Math.max(320, Math.round(window.innerWidth * quality));
  const h = Math.max(240, Math.round(window.innerHeight * quality));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  }
}

window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------------------
//  Интерфейс
// ---------------------------------------------------------------------------

const el = {
  idx: document.getElementById('s-idx'),
  name: document.getElementById('s-name'),
  formula: document.getElementById('s-formula'),
  desc: document.getElementById('s-desc'),
  meta: document.getElementById('s-meta'),
  list: document.getElementById('s-list'),
  fps: document.getElementById('fps'),
  res: document.getElementById('res')
};

const items = SCENES.map((s, i) => {
  const li = document.createElement('li');
  li.innerHTML = `<span class="n">${String(i + 1).padStart(2, '0')}</span><span class="t">${s.name}</span>`;
  li.addEventListener('click', () => setScene(i));
  el.list.appendChild(li);
  return li;
});

function setScene(i) {
  state.scene = ((i % SCENES.length) + SCENES.length) % SCENES.length;
  const s = SCENES[state.scene];
  state.fade = 0;
  state.cam = { theta: s.theta, phi: s.phi };

  el.idx.textContent = String(state.scene + 1).padStart(2, '0');
  el.name.textContent = s.name;
  el.formula.textContent = s.formula;
  el.desc.textContent = s.desc;
  el.meta.textContent = s.meta;

  document.documentElement.style.setProperty('--accent', s.accent);
  document.title = `Сложная геометрия · ${s.name}`;

  items.forEach((li, k) => li.classList.toggle('active', k === state.scene));
}

setScene(0);

// ---------------------------------------------------------------------------
//  Управление
// ---------------------------------------------------------------------------

let dragging = false;
let lastX = 0;
let lastY = 0;

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
  state.lastInput = performance.now() / 1000;
});

canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  state.cam = null;
  state.theta -= dx * 0.006;
  state.phi = Math.max(-1.35, Math.min(1.35, state.phi + dy * 0.005));
  state.lastInput = performance.now() / 1000;
});

const endDrag = (e) => {
  dragging = false;
  state.lastInput = performance.now() / 1000;
  if (e && e.pointerId !== undefined && canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.zoom = Math.max(0.5, Math.min(2.4, state.zoom * Math.exp(e.deltaY * 0.0011)));
  state.lastInput = performance.now() / 1000;
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    state.autoRotate = !state.autoRotate;
    state.lastInput = performance.now() / 1000;
    return;
  }
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= SCENES.length) {
    setScene(n - 1);
    return;
  }
  if (e.key === 'ArrowRight') setScene(state.scene + 1);
  if (e.key === 'ArrowLeft') setScene(state.scene - 1);
});

// ---------------------------------------------------------------------------
//  Математика камеры
// ---------------------------------------------------------------------------

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const normalize = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

const camMat = new Float32Array(9);
const eye = new Float32Array(3);

// ---------------------------------------------------------------------------
//  Цикл
// ---------------------------------------------------------------------------

let last = performance.now();
let accTime = 0;
let accFrames = 0;
let fpsSmooth = 60;

function frame(now) {
  requestAnimationFrame(frame);

  const dt = Math.min(0.06, (now - last) / 1000);
  last = now;
  const time = now / 1000;

  // плавная доводка к ракурсу сцены
  if (state.cam && !dragging) {
    const k = Math.min(1, dt * 3.2);
    const d = Math.atan2(Math.sin(state.cam.theta - state.theta),
                         Math.cos(state.cam.theta - state.theta));
    state.theta += d * k;
    state.phi += (state.cam.phi - state.phi) * k;
    if (Math.abs(d) < 0.004 && Math.abs(state.cam.phi - state.phi) < 0.004) {
      state.cam = null;
    }
  }

  // авто-вращение, если пользователь не трогал сцену
  if (state.autoRotate && !state.cam && time - state.lastInput > 1.6) {
    state.theta += dt * 0.085;
  }

  const scene = SCENES[state.scene];
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const portrait = aspect < 1 ? 1 / aspect : 1;

  const target = scene.dist * state.zoom * portrait * 0.92;
  state.radius += (target - state.radius) * Math.min(1, dt * 4.5);

  const cp = Math.cos(state.phi);
  eye[0] = cp * Math.cos(state.theta) * state.radius;
  eye[1] = Math.sin(state.phi) * state.radius;
  eye[2] = cp * Math.sin(state.theta) * state.radius;

  const forward = normalize([-eye[0], -eye[1], -eye[2]]);
  const right = normalize(cross(forward, [0, 1, 0]));
  const up = cross(right, forward);

  camMat[0] = right[0]; camMat[1] = right[1]; camMat[2] = right[2];
  camMat[3] = up[0];    camMat[4] = up[1];    camMat[5] = up[2];
  camMat[6] = forward[0]; camMat[7] = forward[1]; camMat[8] = forward[2];

  state.fade = Math.min(1, state.fade + dt / 0.45);

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(U.uRes, canvas.width, canvas.height);
  gl.uniform1f(U.uTime, time);
  gl.uniform3f(U.uEye, eye[0], eye[1], eye[2]);
  gl.uniformMatrix3fv(U.uCam, false, camMat);
  gl.uniform1i(U.uScene, state.scene);
  gl.uniform1f(U.uFade, state.fade * state.fade * (3 - 2 * state.fade));
  gl.uniform1f(U.uExposure, 1.15);

  // компенсация композиции: панель справа на десктопе, панель снизу на телефоне
  const wide = window.innerWidth >= 1000 && aspect > 1.15;
  const offsetX = wide ? -0.16 : 0;
  const offsetY = scene.oy + (aspect < 1 ? 0.18 : 0);
  gl.uniform2f(U.uOffset, offsetX, offsetY);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // ---- адаптивное качество ----
  accTime += dt;
  accFrames++;
  if (accFrames >= 26) {
    const avg = accTime / accFrames;
    fpsSmooth = fpsSmooth * 0.5 + (1 / Math.max(avg, 1e-4)) * 0.5;

    if (avg > 0.030 && quality > 0.55) {
      quality = Math.max(0.55, quality * 0.9);
      resize();
    } else if (avg < 0.0155 && quality < 1.3) {
      quality = Math.min(1.3, quality * 1.05);
      resize();
    }
    nearest = quality;

    el.fps.textContent = `${Math.round(fpsSmooth)} fps`;
    el.res.textContent = `${canvas.width}×${canvas.height}`;
    accTime = 0;
    accFrames = 0;
  }
}

requestAnimationFrame(frame);

// ---------------------------------------------------------------------------
//  Потеря контекста (переключение вкладок, сон ноутбука)
// ---------------------------------------------------------------------------

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  fail('Видеокарта отозвала контекст WebGL2. Обновите страницу.');
});
