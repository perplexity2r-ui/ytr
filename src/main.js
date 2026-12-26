import * as THREE from 'three';
import { Terrain } from './terrain.js';
import { Player } from './player.js';
import { TimeField, REWIND_WINDOW } from './timefield.js';
import { Level } from './level.js';
import { Sfx } from './sfx.js';

// ================= Базовая сцена =================
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070b16);
scene.fog = new THREE.Fog(0x070b16, 45, 150);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 600);

// свет
const hemi = new THREE.HemisphereLight(0x8fb7ff, 0x1a1030, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(30, 55, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -75; sun.shadow.camera.right = 75;
sun.shadow.camera.top = 75; sun.shadow.camera.bottom = -75;
sun.shadow.camera.far = 200;
sun.shadow.bias = -0.0005;
scene.add(sun);

// звёзды
{
  const N = 900;
  const arr = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 260 + Math.random() * 160;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(Math.random() * 2 - 1);
    arr[i * 3] = r * Math.sin(ph) * Math.cos(th);
    arr[i * 3 + 1] = Math.abs(r * Math.cos(ph)) * 0.9 - 10;
    arr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({
    color: 0x9db4ff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.8,
    depthWrite: false,
  }));
  scene.add(stars);
}

// ================= Игровые модули =================
const terrain = new Terrain(scene);
const player = new Player(camera, terrain);
player.respawn();
const timefield = new TimeField(scene);
const level = new Level(scene, terrain);
const sfx = new Sfx();

// события уровня -> звук и подсказки
level.onPlate = (p, on) => sfx.plate(on);
level.onUnlock = () => {
  sfx.unlock();
  if (level.onHint) level.onHint('ПОРТАЛ ОТКРЫТ! Доберитесь до него, пока призрак держит плиту.');
};
level.onShard = (n, total) => {
  sfx.shard();
  if (n === total && level.onHint) level.onHint('Все осколки времени собраны!');
};

// кольцо-целеуказатель для искривления пространства
const aimRing = new THREE.Mesh(
  new THREE.RingGeometry(4.4, 5.0, 48),
  new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
);
aimRing.rotation.x = -Math.PI / 2;
aimRing.visible = false;
scene.add(aimRing);

// ================= HUD =================
const $ = (id) => document.getElementById(id);
const elT = $('statT'), elClock = $('statClock'), elKappa = $('statKappa'), elGhost = $('statGhost');
const elPlates = $('statPlates'), elPortal = $('statPortal'), elShards = $('statShards');
const elHint = $('hint'), elFlash = $('flash'), elDmg = $('dmg'), elVig = $('vignette');
const ovStart = $('start'), ovPause = $('pause'), ovWin = $('win'), winText = $('winText');

let hintTimer = null;
level.onHint = (text) => {
  elHint.textContent = text;
  elHint.style.display = 'block';
  if (hintTimer) clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { elHint.style.display = 'none'; }, 7000);
};

function flash(el, ms = 260) {
  el.style.transition = 'none';
  el.style.opacity = '1';
  requestAnimationFrame(() => {
    el.style.transition = `opacity ${ms}ms`;
    el.style.opacity = '0';
  });
}

// ================= Состояние игры =================
let started = false;
let won = false;
let startTime = 0;
let elapsed = 0;
let kappaTimer = 0;
let normalsCounter = 0;
let airTime = 0;

function startGame() {
  started = true;
  sfx.init();
  sfx.resume();
  ovStart.classList.add('hidden');
  ovPause.classList.add('hidden');
  if (!startTime) startTime = performance.now();
  lockPointer();
}

function lockPointer() {
  try {
    const p = renderer.domElement.requestPointerLock({ unadjustedMovement: true });
    if (p && p.catch) p.catch(() => { try { renderer.domElement.requestPointerLock(); } catch (e) {} });
  } catch (e) {
    try { renderer.domElement.requestPointerLock(); } catch (e2) {}
  }
}

ovStart.addEventListener('click', startGame);
ovPause.addEventListener('click', () => { sfx.resume(); ovPause.classList.add('hidden'); lockPointer(); });
ovWin.addEventListener('click', () => { if (won) restart(); });

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (!locked && started && !won) ovPause.classList.remove('hidden');
  else ovPause.classList.add('hidden');
});

function restart() {
  terrain.reset();
  player.reset();
  timefield.samples.length = 0;
  timefield.ghost = null;
  timefield.ghostMesh.visible = false;
  timefield.cooldown = 0;
  level.reset();
  won = false;
  startTime = performance.now();
  elapsed = 0;
  airTime = 0;
  ovWin.style.display = 'none';
  ovWin.classList.add('hidden');
  flash(elFlash, 400);
}

function winGame() {
  won = true;
  level.won = true;
  elapsed = (performance.now() - startTime) / 1000;
  sfx.win();
  winText.textContent =
    `Вы прошли демо за ${elapsed.toFixed(1)} с. Осколков времени собрано: ${level.collectedShards}/${level.shards.length}. ` +
    `Пространство было искривлено, время — перемотано. Нажмите R или кликните, чтобы сыграть снова.`;
  ovWin.style.display = 'flex';
  if (document.pointerLockElement) document.exitPointerLock();
}

// ================= Ввод =================
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') e.preventDefault();
  player.keys[e.code] = true;
  if (e.code === 'Space' && !e.repeat && started && !won && player.onGround) sfx.jump();
  if (e.code === 'KeyT' && started && !won) {
    if (timefield.rewind(performance.now() / 1000, player)) {
      level.ghostUsedOnce = true;
      sfx.rewind();
      flash(elFlash, 500);
    }
  }
  if (e.code === 'KeyR') {
    if (started) restart();
  }
});
window.addEventListener('keyup', (e) => { player.keys[e.code] = false; });

let dragging = false;
renderer.domElement.addEventListener('mousedown', (e) => { if (e.button === 0) dragging = true; });
window.addEventListener('mouseup', () => { dragging = false; });
window.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === renderer.domElement || dragging) {
    player.addLook(e.movementX, e.movementY);
  }
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ================= Игровой цикл =================
const clock = new THREE.Clock();
const camDir = new THREE.Vector3();

function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = performance.now() / 1000;

  if (started && !won) {
    // искривление пространства под прицелом
    camera.getWorldDirection(camDir);
    const hit = terrain.raycast(camera.position, camDir, 70);
    let bending = false;
    if (hit) {
      aimRing.visible = true;
      aimRing.position.set(hit.x, hit.y + 0.12, hit.z);
      if (player.keys['KeyF']) { terrain.deform(hit.x, hit.z, 5.5, 26 * dt); bending = true; }
      if (player.keys['KeyG']) { terrain.deform(hit.x, hit.z, 5.5, -26 * dt); bending = true; }
      aimRing.material.color.setHex(player.keys['KeyF'] ? 0x4ade80 : player.keys['KeyG'] ? 0xfbbf24 : 0x22d3ee);
      aimRing.material.opacity = 0.4 + 0.25 * Math.sin(t * 6);
    } else {
      aimRing.visible = false;
    }
    if (bending && ++normalsCounter % 2 === 0) terrain.geo.computeVertexNormals();

    player.update(dt);
    timefield.record(t, player);
    timefield.update(dt, t, level.plates, terrain);
    level.update(dt, t, player);

    // звук приземления после долгого полёта
    if (!player.onGround) airTime += dt;
    else if (airTime > 0.45) { sfx.land(); airTime = 0; }
    else airTime = 0;

    if (level.won) winGame();

    // HUD
    elapsed = (performance.now() - startTime) / 1000;
    elClock.textContent = elapsed.toFixed(1);
    elT.textContent = (t % 1000).toFixed(1);
    elGhost.textContent = timefield.ghostActive() ? 'АКТИВЕН' : (timefield.canRewind() ? 'готов (T)' : 'перезарядка');
    elVig.style.opacity = timefield.ghostActive() ? '0.55' : '0';
    elPlates.textContent = `${level.plates.filter((p) => p.active).length}/${level.plates.length}`;
    elPortal.textContent = level.unlocked ? 'ОТКРЫТ' : 'заперт';
    elPortal.style.color = level.unlocked ? '#4ade80' : '#fda4af';
    elShards.textContent = `${level.collectedShards}/${level.shards.length}`;
    kappaTimer -= dt;
    if (kappaTimer <= 0) {
      kappaTimer = 0.25;
      const k = terrain.curvatureAt(player.pos.x, player.pos.z) * 1000;
      const label = k > 0.5 ? 'сферическая' : k < -0.5 ? 'седловая' : 'плоская';
      elKappa.textContent = `${k >= 0 ? '+' : ''}${k.toFixed(1)} · ${label}`;
      elKappa.style.color = k > 0.5 ? '#a5f3fc' : k < -0.5 ? '#fda4af' : '#94a3b8';
    }

    // вспышка и звук при падении в пустоту
    if (player.respawnCount !== (tick._rc || 0)) {
      tick._rc = player.respawnCount;
      flash(elDmg, 450);
      sfx.fall();
    }
  }

  renderer.render(scene, camera);
}
tick();
