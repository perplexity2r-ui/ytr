import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { createTextures } from './world/textures.js';
import { Terrain, WATER_Y, riverX } from './world/terrain.js';
import { SkySystem } from './world/sky.js';
import { Vegetation } from './world/vegetation.js';
import { Weather } from './world/weather.js';
import { Structures } from './world/structures.js';
import { Animals } from './entities/animals.js';
import { Player } from './player/player.js';
import { Vitals } from './systems/vitals.js';
import { Inventory, ITEMS, RECIPES } from './systems/items.js';
import { UI } from './ui/ui.js';
import { AudioSystem } from './systems/audio.js';
import { clamp } from './utils/noise.js';

const params = new URLSearchParams(location.search);
const QUALITY_KEY = 'taiga-quality';
let quality = sessionStorage.getItem(QUALITY_KEY) || (params.get('q') || 'medium');

const canvas = document.getElementById('game');
const ui = new UI();
const audio = new AudioSystem();

const state = {
  mode: 'loading', // loading | cinematic | playing | panel | paused | sleeping | dead
  tab: 'inv',
  target: null,
  selectedSlot: null,
  selectedRecipe: null,
  torchOn: false,
  aiming: false,
  bowDraw: 0,
  drawing: false,
  swingT: 0,
  attackCd: 0,
  gameHours: 0,
  totalDistance: 0,
  firesBuilt: 0,
  sheltersBuilt: 0,
  kills: 0,
  drankWater: false,
  objectiveIndex: 0,
  noticeTimer: 0,
  pickupsTaken: 0,
};

const view = {
  group: null,
  itemGroup: null,
  torchLight: null,
  torchFlame: null,
  hands: null,
  model: null,
  itemId: null,
  torchBurn: 0,
};

// ============================ renderer ============================
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : quality === 'low' ? 0.9 : 1.35));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.82;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xa9bcc0, 0.0032);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.07, 1800);
camera.position.set(0, 5, 0);
scene.add(camera);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.3, 0.65, 0.86);
composer.addPass(bloom);
composer.addPass(new SMAAPass());
composer.addPass(new OutputPass());

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.62 },
    uGrain: { value: 0.032 },
    uSat: { value: 1.14 },
    uContrast: { value: 1.09 },
    uResolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */`
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uSat, uContrast;
    uniform vec2 uResolution;
    varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 uv = vUv - 0.5;
      float vig = smoothstep(0.95, 0.18, length(uv) * 1.25);
      c.rgb *= mix(1.0, vig, uVignette);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb = (c.rgb - 0.5) * uContrast + 0.5;
      c.rgb += vec3(0.015, 0.009, -0.004) * (1.0 - l);
      c.rgb += vec3(-0.006, 0.0, 0.012) * l;
      float n = fract(sin(dot(vUv * uResolution + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      c.rgb += (n - 0.5) * uGrain;
      gl_FragColor = c;
    }`,
};
const gradePass = new ShaderPass(GradeShader);
composer.addPass(gradePass);
gradePass.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);

// ============================ world ============================
let textures, terrain, sky, vegetation, structures, animals, player, vitals, inventory, weather;
let started = false;
let lastTime = performance.now();
let elTime = 0;
let cinematicT = 0;

const objectives = [
  { title: 'Соберите хворост', text: () => 'Соберите хворост и камни у реки (E)', check: () => inventory.count('stick') >= 2 || state.pickupsTaken >= 2 },
  { title: 'Разожгите костёр', text: () => 'Разожгите костёр до темноты', check: () => structures.list.some((f) => f.kind === 'fire' && f.burning) },
  { title: 'Найдите воду', text: () => 'Наберите воду в реке и вскипятите её', check: () => state.drankWater },
  { title: 'Добудьте мясо', text: () => 'Добудьте мясо и приготовьте его на огне', check: () => state.kills > 0 },
  { title: 'Постройте укрытие', text: () => 'Постройте укрытие из жердей', check: () => state.sheltersBuilt > 0 },
  { title: 'Переживите ночь', text: () => 'Переживите первую ночь', check: () => sky.day >= 2 },
  { title: 'Держитесь', text: () => 'Продержитесь трое суток в тайге', check: () => sky.day >= 4 },
];
state.objective = objectives[0];

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

// ============================ init ============================
async function init() {
  ui.showLoading('Подготовка графики…', 0.04);
  await nextFrame();

  textures = createTextures(renderer);

  ui.showLoading('Генерация ландшафта и реки…', 0.22);
  await nextFrame();

  terrain = new Terrain(9137);
  terrain.build(scene, textures, quality);

  ui.showLoading('Небо, свет и атмосфера…', 0.42);
  await nextFrame();
  sky = new SkySystem(scene, renderer);
  sky.setQuality(quality);
  sky.updateSun();
  sky.updateEnvironment();

  ui.showLoading('Выращиваем тайгу…', 0.55);
  await nextFrame();
  weather = new Weather(scene, quality);
  vegetation = new Vegetation(scene, terrain, textures, quality);
  vegetation.build();

  structures = new Structures(scene, terrain, textures);
  animals = new Animals(scene, terrain, textures, quality);
  vitals = new Vitals();
  inventory = new Inventory(24);

  // ----- spawn point: river bank -----
  let spawnX = riverX(10) + 15, spawnZ = 10;
  for (let i = 0; i < 80; i++) {
    const h = terrain.heightAt(spawnX, spawnZ);
    if (h > WATER_Y + 0.7 && terrain.slopeAt(spawnX, spawnZ) < 0.28) break;
    spawnX += 0.6;
  }
  const spawnY = terrain.heightAt(spawnX, spawnZ);
  const spawn = { x: spawnX, y: spawnY, z: spawnZ, yaw: Math.PI * 0.5 };

  player = new Player({ camera, terrain, vegetation, vitals, dom: canvas, spawn });
  player.enabled = false;

  vegetation.spawnStarter(new THREE.Vector3(spawnX, spawnY, spawnZ));
  inventory.add('waterskin', 1, { water: 0, clean: false });

  ui.showLoading('Населяем лес…', 0.78);
  await nextFrame();
  animals.populate(new THREE.Vector3(spawnX, spawnY, spawnZ));

  buildViewmodel();
  bindEvents();
  inventory.on(() => refreshHeld());

  ui.showLoading('Финальная сборка…', 0.94);
  await nextFrame();

  sky.update(0.016, camera, new THREE.Vector3(spawnX, spawnY, spawnZ));
  sky.updateEnvironment();

  // warm up shaders so the first frames don't hitch
  renderer.compile(scene, camera);

  ui.showLoading('Готово', 1);
  await nextFrame();
  ui.hideLoading();
  state.mode = 'cinematic';
  ui.setStartEnabled(true, 'НАЧАТЬ ВЫЖИВАНИЕ');
  const api = {
    interact,
    craft: (id) => {
      const r = RECIPES.find((x) => x.id === id);
      if (!r) return 'no recipe';
      if (!inventory.canCraft(r)) return 'missing';
      inventory.craft(r);
      refreshHeld();
      ui.refreshInventory(inventory);
      ui.refreshCraft(inventory);
      return 'ok';
    },
    place: (id) => { const sl = inventory.findSlot(id); if (sl) tryPlace(sl); return structures.list.length; },
    fire: () => structures.list.find((f) => f.kind === 'fire') || null,
    useFire: (f) => { const target = f || structures.list.find((x) => x.kind === 'fire'); if (!target) return 'no fire'; useFire(target); return target.burning; },
    sleep: startSleep,
    drink: drinkFromRiver,
    setHour: (h) => { sky.hour = h; sky.updateSun(); },
    teleport: (x, z, yaw = 0, pitch = 0) => {
      player.position.set(x, terrain.heightAt(x, z), z);
      player.yaw = yaw; player.pitch = pitch;
      camera.position.set(x, terrain.heightAt(x, z) + 1.66, z);
    },
    face: (x, z) => { player.yaw = Math.atan2(-(x - player.position.x), -(z - player.position.z)); },
    spawn: (kind, x, z) => animals.spawn(kind, x, z),
    attack: meleeAttack,
    shoot: (c = 1) => fireArrow(c),
    nearest: (type) => {
      let best = null, bd = Infinity;
      for (const it of vegetation.interactables) {
        if (type && it.type !== type) continue;
        const p = new THREE.Vector3(); it.mesh.getWorldPosition(p);
        const d = p.distanceTo(player.position);
        if (d < bd) { bd = d; best = it; }
      }
      return best ? { type: best.type, x: best.mesh.position.x, z: best.mesh.position.z, dist: bd, data: best.data || null } : null;
    },
    removeItem: (id, n = 1) => inventory.remove(id, n),
    damage: (n) => vitals.damage(n, 'Тест'),
    spawnInFront: (kind = 'deer', dist = 1.8) => {
      const d = player.forwardVector(new THREE.Vector3());
      const a = animals.spawn(kind, player.position.x + d.x * dist, player.position.z + d.z * dist, null, true);
      if (a) { a.state = 'idle'; a.timer = 999; }
      return a ? { kind, x: a.pos.x, z: a.pos.z, hp: a.health } : null;
    },
    weather: (state) => { if (!weather) return 'no weather'; weather.set(state); return { state: weather.state, rain: +weather.rain.toFixed(2), cloud: +weather.cloud.toFixed(2) }; },
    perfLow: () => {
      renderer.shadowMap.enabled = false;
      sky.sunLight.castShadow = false;
      vegetation.grass.visible = false;
      vegetation.aoMesh.visible = false;
      return 'low';
    },
    perfHigh: () => {
      renderer.shadowMap.enabled = true;
      sky.sunLight.castShadow = true;
      vegetation.grass.visible = true;
      vegetation.aoMesh.visible = true;
      return 'high';
    },
    addItems: (list) => { for (const [id, n] of list) inventory.add(id, n); return inventory.slots.length; },
    noRender: (v) => { state.noRender = !!v; return state.noRender; },
    killFront: (dmg = 400) => {
      const d = player.forwardVector(new THREE.Vector3());
      const a = animals.spawn('deer', player.position.x + d.x * 1.9, player.position.z + d.z * 1.9, null, true);
      if (!a) return 'no spawn';
      animals.damage(a, dmg, d);
      return { dead: !!a.dead, animals: animals.list.filter((x) => !x.dead).length };
    },
    atFire: () => {
      const f = structures.list.find((x) => x.kind === 'fire');
      if (!f) return 'no fire';
      player.position.set(f.group.position.x + 1.6, terrain.heightAt(f.group.position.x + 1.6, f.group.position.z), f.group.position.z);
      player.yaw = Math.PI * 0.5;
      return { fire: true, burning: f.burning };
    },
    inv: () => inventory.slots.map((sl) => ({ id: sl.id, n: sl.count, state: sl.state || null })),
    stats: () => ({ hp: vitals.health, hunger: vitals.hunger, thirst: vitals.thirst, temp: vitals.temp, fatigue: vitals.fatigue, wet: vitals.wetness, mode: state.mode, hour: sky.hour, day: sky.day, fires: structures.list.filter(f=>f.kind==='fire').length, shelters: structures.list.filter(f=>f.kind==='shelter').length, weather: weather ? weather.state : 'none', rain: weather ? +weather.rain.toFixed(2) : 0 }),
  };
  window.__game = { scene, renderer, camera, sky, terrain, vegetation, structures, animals, player, vitals, inventory, state, textures, api, get ready() { return true; } };
  animate();
}

// ============================ events ============================
function bindEvents() {
  ui.bindStart({
    onStart: startGame,
    onQuality: (q) => {
      quality = q;
      sessionStorage.setItem(QUALITY_KEY, q);
      location.reload();
    },
  });

  ui.bindPanel({
    inventory,
    onClose: closePanel,
    onTab: (tab) => { state.tab = tab; ui.setTab(tab); ui.refreshInventory(inventory); ui.refreshCraft(inventory); },
    onSelectSlot: (slot) => { state.selectedSlot = slot; },
    onSelectRecipe: (recipe) => { state.selectedRecipe = recipe; },
    onUse: useSlot,
    onEquip: (slot) => { inventory.equip(slot); refreshHeld(); },
    onDrop: dropSlot,
    onCraft: craftRecipe,
  });

  ui.bindRespawn(() => {
    sessionStorage.setItem(QUALITY_KEY, quality);
    location.reload();
  });

  document.addEventListener('pointerlockchange', () => {
    if (!player) return;
    const locked = document.pointerLockElement === canvas;
    if (!locked && state.mode === 'playing' && player.hasLockedEver) {
      state.mode = 'paused';
      player.lookEnabled = false;
      ui.showPause(true);
      ui.setHint(null);
    } else if (locked && state.mode === 'paused') {
      state.mode = 'playing';
      player.lookEnabled = true;
      ui.showPause(false);
    }
    if (locked && state.mode === 'playing') player.lookEnabled = true;
  });

  window.addEventListener('keydown', (e) => {
    if (!started) return;
    if (e.code === 'Escape') {
      if (state.mode === 'panel') { closePanel(); return; }
      if (state.mode === 'playing') {
        state.mode = 'paused';
        player.lookEnabled = false;
        player.releaseLock?.();
        ui.showPause(true);
        ui.setHint(null);
      }
      return;
    }
    if (state.mode === 'dead') return;
    if (e.code === 'Tab') {
      e.preventDefault();
      if (state.mode === 'panel') closePanel(); else openPanel('inv');
      return;
    }
    if (e.code === 'KeyC') {
      if (state.mode === 'panel' && state.tab === 'craft') closePanel(); else openPanel('craft');
      return;
    }
    if (state.mode !== 'playing' && state.mode !== 'sleeping') return;
    if (state.mode === 'sleeping') return;
    if (e.code === 'KeyE') { interact(); return; }
    if (e.code === 'KeyF') { toggleTorch(); return; }
    if (e.code === 'KeyQ') { dropHeld(); return; }
    if (/^Digit[1-6]$/.test(e.code)) {
      const idx = Number(e.code.slice(5)) - 1;
      const slot = inventory.slots[idx];
      if (slot) { inventory.equip(slot); refreshHeld(); }
    }
  });

  window.addEventListener('resize', onResize);
  window.addEventListener('blur', () => { player?.keys.clear(); });

  canvas.addEventListener('click', () => {
    if (state.mode !== 'playing') return;
    if (!player.locked && !player.hasLockedEver) player.requestLock();
    player.lookEnabled = true;
  });
  document.getElementById('pause').addEventListener('click', () => {
    if (state.mode !== 'paused') return;
    state.mode = 'playing';
    player.enabled = true;
    player.lookEnabled = true;
    ui.showPause(false);
    player.requestLock();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextlost', (e) => { console.error('WEBGL CONTEXT LOST'); e.preventDefault(); });
  canvas.addEventListener('mousedown', (e) => {
    if (state.mode !== 'playing') return;
    if (!player.locked && !player.hasLockedEver) player.requestLock();
    player.lookEnabled = true;
    if (e.button === 0) primaryDown();
    if (e.button === 2) { state.aiming = true; player.aiming = true; }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) primaryUp();
    if (e.button === 2) { state.aiming = false; player.aiming = false; }
  });

  player.callbacks.footstep = (surface, intensity) => audio.footstep(surface, intensity);
  player.callbacks.jump = () => audio.footstep('grass', 0.4);
  player.callbacks.land = (impact) => { if (impact > 4) audio.footstep('grass', Math.min(1, impact / 10)); };
  player.callbacks.damage = (dmg) => { ui.flashDamage(0.25 + dmg / 90); audio.hit(true); };

  animals.onDeath = (a) => {
    state.kills++;
    const sp = a.species;
    audio.hit(true);
    ui.notify(`Добыт ${sp.name.toLowerCase()}. Тушу можно разделать (E).`, 'good');
    const item = {
      mesh: a.group, type: 'carcass', animal: a, radius: 3.0, label: 'Свежевать тушу',
      data: { meat: sp.meat, hide: sp.hide, name: sp.name },
    };
    vegetation.interactables.push(item);
    a.interactable = item;
  };
  animals.onAttackPlayer = (dmg) => {
    vitals.damage(dmg, 'Волки');
    vitals.addBleeding(0.75);
    ui.flashDamage(0.75);
    ui.notify('Волк вцепился в вас! Остановите кровь повязкой.', 'bad');
    player.addShake(0.8);
    audio.hit(true);
  };
  animals.onHowl = (dist) => audio.howl(dist);
  animals.onSound = () => {};

  onResize();
}

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  gradePass.uniforms.uResolution.value.set(w, h);
}

// ============================ start ============================
function startGame() {
  if (!started) {
    audio.init();
    started = true;
  }
  ui.hideStart();
  ui.showHUD();
  state.mode = 'playing';
  player.enabled = true;
  player.lookEnabled = true;
  player.requestLock();
  ui.notify('Ты очнулся на берегу. Холодно. Нужен огонь.', 'warn');
  setTimeout(() => {
    if (state.mode === 'playing' && !player.locked) {
      ui.notify('Курсор не захвачен браузером — обзор работает при зажатой кнопке мыши.', 'warn');
    }
  }, 1200);
  ui.subtitle('Тайга не спрашивает, готов ли ты.', 6);
  ui.setObjective('Соберите хворост и камни у реки (E)');
}

// ============================ panels ============================
function openPanel(tab) {
  if (state.mode === 'dead' || state.mode === 'sleeping') return;
  state.mode = 'panel';
  state.tab = tab;
  player.enabled = false;
  player.keys.clear();
  player.releaseLock();
  ui.showPause(false);
  ui.openPanel(tab, { inventory });
  ui.setHint(null);
  ui.setTab(tab);
}

function closePanel() {
  ui.closePanel();
  state.mode = 'playing';
  player.enabled = true;
  player.lookEnabled = true;
  player.keys.clear();
  player.requestLock();
}

function craftRecipe(recipe) {
  if (!recipe) return;
  if (inventory.craft(recipe)) {
    ui.notify(`Изготовлено: ${ITEMS[recipe.result.id].name}${recipe.result.count > 1 ? ' ×' + recipe.result.count : ''}`, 'good');
    audio.hit(false);
    ui.refreshInventory(inventory);
    ui.refreshCraft(inventory);
    if (recipe.result.id === 'bow') ui.notify('Лук готов. Возьмите его в руку.', '');
    refreshHeld();
  } else {
    ui.notify('Не хватает материалов или инструмента', 'bad');
  }
}

function useSlot(slot) {
  const def = ITEMS[slot.id];
  if (!def) return;
  if (def.kind === 'build') {
    closePanel();
    tryPlace(slot);
    return;
  }
  const res = vitals.consume(slot);
  if (!res) return;
  if (!res.ok) { ui.notify(res.message, 'warn'); return; }
  if (slot.id !== 'waterskin') inventory.removeSlot(slot);
  else inventory.emit();
  ui.notify(res.message, res.bad ? 'bad' : '');
  if (res.bad) ui.flashDamage(0.2);
  if (def.kind === 'food') audio.eat();
  if (def.kind === 'water' || slot.id === 'waterskin') { audio.drink(); state.drankWater = true; }
  if (slot.id === 'bandage') audio.footstep('grass', 0.4);
  ui.refreshInventory(inventory);
}

function dropSlot(slot) {
  const def = ITEMS[slot.id];
  if (!def) return;
  const n = slot.count;
  inventory.removeSlot(slot);
  state.selectedSlot = null;
  ui.notify(`Выбросили: ${def.name}${n > 1 ? ' ×' + n : ''}`, '');
  ui.refreshInventory(inventory);
  refreshHeld();
}

function dropHeld() {
  const slot = inventory.equippedSlot();
  if (!slot) return;
  dropSlot(slot);
}

// ============================ placement ============================
function tryPlace(slot) {
  const def = ITEMS[slot.id];
  const dir = player.forwardVector();
  const x = player.position.x + dir.x * 2.4;
  const z = player.position.z + dir.z * 2.4;
  const y = terrain.heightAt(x, z);
  const slope = terrain.slopeAt(x, z);
  if (y < WATER_Y + 0.3) { ui.notify('Здесь слишком мокро. Нужно ровное сухое место.', 'bad'); return; }
  if (slope > 0.34) { ui.notify('Склон слишком крутой. Найдите ровное место.', 'bad'); return; }
  for (const s of structures.list) {
    if (s.kind === 'fire' && Math.hypot(s.group.position.x - x, s.group.position.z - z) < 3) {
      ui.notify('Слишком близко к другому костру.', 'bad');
      return;
    }
  }
  if (slot.id === 'campfire_kit') {
    const fire = structures.createCampfire(x, y, z);
    fire.userData = {};
    const item = {
      mesh: fire.group, type: 'fire', fire, radius: 4.2, label: 'Разжечь костёр',
      data: {},
    };
    vegetation.interactables.push(item);
    inventory.removeSlot(slot);
    state.firesBuilt++;
    ui.notify('Костёр сложен. Нужен кремень, чтобы высечь искру (E).', 'good');
    audio.footstep('rock', 0.5);
    ui.refreshInventory(inventory);
    refreshHeld();
  } else if (slot.id === 'shelter_kit') {
    const shelter = structures.createShelter(x, y, z, player.yaw + Math.PI);
    const item = {
      mesh: shelter.group, type: 'shelter', shelter, radius: 3.6, label: 'Спать в укрытии', data: {},
    };
    vegetation.interactables.push(item);
    inventory.removeSlot(slot);
    state.sheltersBuilt++;
    ui.notify('Укрытие готово. Здесь можно переждать ночь и выспаться.', 'good');
    ui.refreshInventory(inventory);
    refreshHeld();
  }
}

// ============================ interaction ============================
function scanTarget() {
  if (!player) return null;
  const camPos = camera.position;
  const fwd = player.forwardVector(new THREE.Vector3());
  let best = null, bestScore = Infinity;
  for (const item of vegetation.interactables) {
    const p = new THREE.Vector3();
    item.mesh.getWorldPosition(p);
    if (item.type === 'fire' || item.type === 'shelter') p.y += 0.8;
    else p.y += 0.3;
    const to = p.clone().sub(camPos);
    const dist = to.length();
    const reach = item.radius || 3;
    if (dist > reach) continue;
    to.normalize();
    const dot = to.dot(fwd);
    if (dot < 0.25 && item.type !== 'fire') continue;
    const score = dist * 0.6 + (1 - dot) * 3.0;
    if (score < bestScore) { bestScore = score; best = item; }
  }
  return best;
}

function buildInteractionTarget() {
  const item = scanTarget();
  if (item) {
    let label = item.label;
    if (item.type === 'fire') {
      const actions = fireActions(item.fire);
      let pick = actions[0];
      if (vitals.thirst < 55) pick = actions.find((a) => a.type === 'boil') || pick;
      label = pick.label;
    } else if (item.type === 'carcass') {
      label = inventory.hasTool('knife') ? 'Свежевать тушу' : 'Нужен каменный нож';
    } else if (item.type === 'shelter') {
      label = sky.hour > 5 && sky.hour < 8 ? 'Здесь не уснуть — уже утро' : 'Спать в укрытии';
    } else if (item.type === 'bush') {
      label = item.data.berriesLeft > 0 ? 'Собрать ягоды и волокна' : 'Собрать волокна';
    }
    ui.setHint(label, 'E');
    state.target = item;
    return item;
  }

  // water
  const fwd = player.forwardVector(new THREE.Vector3());
  const wx = player.position.x + fwd.x * 2.0;
  const wz = player.position.z + fwd.z * 2.0;
  if (terrain.heightAt(wx, wz) < WATER_Y - 0.1 || player.inWater > 0.7) {
    const skin = inventory.slots.find((s) => s.id === 'waterskin');
    const canFill = skin && !skin.state?.water;
    ui.setHint(canFill ? 'Набрать воду во флягу' : 'Выпить сырую воду из реки', 'E');
    state.target = { type: 'water' };
    return state.target;
  }
  ui.setHint(null);
  state.target = null;
  return null;
}

function interact() {
  const t = state.target || buildInteractionTarget();
  if (!t) return;
  switch (t.type) {
    case 'stick':
      if (inventory.add('stick', 1)) { vegetation.removeInteractable(t); state.pickupsTaken++; ui.notify('Подобрали хворост.', ''); audio.footstep('grass', 0.3); }
      else ui.notify('Рюкзак переполнен', 'bad');
      break;
    case 'stone':
      if (inventory.add('stone', 1)) { vegetation.removeInteractable(t); state.pickupsTaken++; ui.notify('Подобрали камень.', ''); }
      else ui.notify('Рюкзак переполнен', 'bad');
      break;
    case 'flint':
      if (inventory.add('flint', 1)) { vegetation.removeInteractable(t); ui.notify('Кремень. Теперь можно высечь огонь.', 'good'); }
      else ui.notify('Рюкзак переполнен', 'bad');
      break;
    case 'bush': {
      const gained = [];
      if (t.data.berriesLeft > 0) {
        const n = Math.min(4, t.data.berriesLeft);
        if (inventory.add('berries', n)) {
          t.data.berriesLeft -= n;
          t.data.meshes.forEach((m, i) => { m.visible = i < t.data.berriesLeft; });
          gained.push(`ягоды ×${n}`);
        }
      }
      if (inventory.add('fiber', 2)) gained.push('волокна ×2');
      if (gained.length) ui.notify(`Собрано: ${gained.join(', ')}`, 'good');
      else ui.notify('Рюкзак переполнен', 'bad');
      break;
    }
    case 'mushroom':
      if (inventory.add('mushroom', 1)) {
        vegetation.removeInteractable(t);
        ui.notify(t.data.poison ? 'Гриб. Пахнет как-то не так…' : 'Съедобный гриб.', t.data.poison ? 'warn' : 'good');
      }
      break;
    case 'deadTree':
      if (inventory.add('stick', t.data.wood)) {
        ui.notify(`Сломали сучья: хворост ×${t.data.wood}`, 'good');
        vegetation.removeInteractable(t);
        audio.hit(false);
      } else ui.notify('Рюкзак переполнен', 'bad');
      break;
    case 'log':
      if (inventory.add('stick', t.data.wood)) {
        ui.notify(`Разобрали валежник: хворост ×${t.data.wood}`, 'good');
        vegetation.removeInteractable(t);
        audio.hit(false);
      }
      break;
    case 'carcass': {
      const knife = inventory.hasTool('knife');
      if (!knife) { ui.notify('Нужен каменный нож, чтобы снять шкуру и мясо.', 'bad'); break; }
      const d = t.data;
      const added = [];
      if (inventory.add('meat_raw', d.meat)) added.push(`мясо ×${d.meat}`);
      if (d.hide && inventory.add('hide', d.hide)) added.push(`шкура ×${d.hide}`);
      if (added.length) {
        ui.notify(`Туша разделана: ${added.join(', ')}`, 'good');
        audio.hit(true);
        vegetation.removeInteractable(t);
        animals.remove(t.animal);
      } else ui.notify('Рюкзак переполнен', 'bad');
      break;
    }
    case 'fire':
      useFire(t.fire);
      break;
    case 'shelter':
      if (sky.hour > 5 && sky.hour < 8) { ui.notify('Вы уже выспались. Ночью здесь будет теплее.', ''); break; }
      startSleep();
      break;
    case 'water':
      drinkFromRiver();
      break;
    default:
      break;
  }
  ui.refreshInventory(inventory);
  refreshHeld();
}

function fireActions(fire) {
  const skin = inventory.slots.find((s) => s.id === 'waterskin' && s.state?.water && !s.state.clean);
  const hasMeat = inventory.count('meat_raw') > 0;
  const hasSticks = inventory.count('stick') >= 2;
  const actions = [];
  if (!fire.burning) {
    const hasTorch = view.itemId === 'torch' && state.torchOn;
    const canLight = inventory.count('flint') > 0 || hasTorch;
    actions.push({
      type: 'ignite',
      label: canLight ? 'Высечь искру кремнем' : 'Нужен кремень',
      run: () => {
        if (!canLight) { ui.notify('Нужен кремень. Ищите гладкие камни на берегу реки.', 'bad'); return; }
        if (inventory.count('stick') <= 0) { ui.notify('Нужен хворост для растопки.', 'bad'); return; }
        inventory.remove('stick', 1);
        structures.ignite(fire, 0.5);
        audio.ignite();
        ui.notify('Искра попала в трут. Костёр занялся!', 'good');
        state.firesBuilt++;
        ui.setObjective('Костёр горит. Не дайте ему погаснуть.');
      },
    });
    return actions;
  }
  if (hasMeat) {
    actions.push({
      type: 'cook', label: 'Пожарить мясо на огне',
      run: () => {
        inventory.remove('meat_raw', 1);
        inventory.add('meat_cooked', 1);
        ui.notify('Мясо зажарилось на углях. Пахнет дымом.', 'good');
        audio.ignite();
      },
    });
  }
  if (skin) {
    actions.push({
      type: 'boil', label: 'Вскипятить воду во фляге',
      run: () => {
        skin.state.clean = true;
        ui.notify('Вода прокипячена. Теперь её можно пить без риска.', 'good');
        audio.ignite();
      },
    });
  }
  if (hasSticks) {
    actions.push({
      type: 'fuel', label: 'Подложить хворост в костёр',
      run: () => {
        inventory.remove('stick', 2);
        structures.addFuel(fire, 0.28);
        ui.notify('Подкинули хвороста. Огонь стал ярче.', '');
        audio.ignite();
      },
    });
  }
  actions.push({
    type: 'warm', label: 'Согреться у огня',
    run: () => ui.notify('У огня тепло. Восстановите силы, но не забудьте про дрова.', ''),
  });
  return actions;
}

function useFire(fire) {
  if (!fire) return;
  const actions = fireActions(fire);
  // prefer tending to the most urgent need
  let action = actions[0];
  if (vitals.thirst < 55) {
    const boil = actions.find((a) => a.type === 'boil');
    if (boil) action = boil;
  }
  action.run();
}

function drinkFromRiver() {
  const skin = inventory.slots.find((s) => s.id === 'waterskin');
  if (skin && !skin.state?.water) {
    skin.state.water = 1;
    skin.state.clean = false;
    inventory.emit();
    state.drankWater = true;
    ui.notify('Фляга наполнена речной водой. Прокипятите её на огне.', 'warn');
    audio.drink();
    return;
  }
  vitals.thirst = clamp(vitals.thirst + 30, 0, 100);
  vitals.wetness = clamp(vitals.wetness + 4, 0, 100);
  state.drankWater = true;
  audio.drink();
  if (Math.random() < 0.4) {
    vitals.sicken(130);
    ui.notify('Вы напились сырой воды. Живот скрутило — возможно, бактерии.', 'bad');
  } else {
    ui.notify('Вы напились из реки. Вкус тины и холода.', 'warn');
  }
}

function startSleep() {
  if (!started) return;
  const early = sky.hour > 4.5 && sky.hour < 18.5;
  if (early && vitals.fatigue < 70) {
    ui.notify('Слишком рано. Ночью в укрытии будет теплее и безопаснее.', '');
    return;
  }
  state.mode = 'sleeping';
  player.lookEnabled = false;
  player.enabled = false;
  player.keys.clear();
  player.releaseLock();
  ui.sleepFade(true);
  const startHour = sky.hour;
  const targetHour = 6.35;
  const hours = ((targetHour - startHour) + 24) % 24;
  state.sleep = { startHour, targetHour, hours, t: 0, duration: 3.6 };
  ui.hideHint();
  audio.footstep('grass', 0.3);
}

function endSleep() {
  state.mode = 'playing';
  player.enabled = true;
  player.lookEnabled = true;
  ui.sleepFade(false);
  const vit = vitals;
  vit.fatigue = Math.max(0, vit.fatigue - 78);
  vit.health = Math.min(100, vit.health + 16);
  vit.temp = Math.max(vit.temp, 36.7);
  vit.wetness = Math.max(0, vit.wetness - 55);
  vit.stamina = 100;
  player.requestLock();
  ui.notify('Вы проснулись на рассвете. Силы восстановлены.', 'good');
  ui.subtitle('Новый день. Лес снова молчит.', 5);
}

// ============================ combat ============================
function primaryDown() {
  const held = inventory.equippedSlot();
  const def = held ? ITEMS[held.id] : null;
  if (def?.tool === 'bow') {
    if (inventory.count('arrow') <= 0) { ui.notify('Нет стрел. Смастерите их (C).', 'bad'); return; }
    state.drawing = true;
    state.bowDraw = 0;
    return;
  }
  meleeAttack();
}

function primaryUp() {
  if (state.drawing) {
    state.drawing = false;
    fireArrow(state.bowDraw);
    state.bowDraw = 0;
  }
}

function meleeAttack() {
  if (state.attackCd > 0) return;
  const held = inventory.equippedSlot();
  const def = held ? ITEMS[held.id] : null;
  const dmg = def?.damage ?? 6;
  const range = def?.range ?? 1.6;
  state.attackCd = def?.tool === 'axe' ? 0.85 : def?.tool === 'spear' ? 0.7 : 0.5;
  state.swingT = 1;
  audio.swing();
  const dir = player.forwardVector(new THREE.Vector3());
  let hit = animals.raycast(camera.position, dir, range, 0.2);
  if (!hit) {
    const near = animals.nearestInCone(player.position, dir, range + 0.7, 0.5);
    if (near) hit = { animal: near, dist: range };
  }
  if (hit) {
    const animal = hit.animal;
    const killed = animals.damage(animal, dmg, dir);
    ui.flashHit();
    audio.hit(true);
    if (!killed) ui.notify(`Попадание: ${animal.species.name} ранен.`, '');
  } else {
    const fwd = player.position.clone().addScaledVector(dir, 1.2);
    if (terrain.heightAt(fwd.x, fwd.z) < WATER_Y) audio.footstep('water', 0.6);
  }
}

function fireArrow(charge) {
  if (inventory.count('arrow') <= 0) return;
  inventory.remove('arrow', 1);
  const dir = player.forwardVector(new THREE.Vector3());
  const origin = camera.position.clone().addScaledVector(dir, 0.6);
  origin.y -= 0.05;
  const speed = 34 + charge * 26;
  const arrow = makeArrowMesh();
  arrow.position.copy(origin);
  scene.add(arrow);
  const vel = dir.clone().multiplyScalar(speed);
  vel.y += 0.6;
  projectiles.push({ mesh: arrow, pos: origin.clone(), vel, life: 22, charge });
  audio.bow();
  player.addShake(0.18);
}

const projectiles = [];
let arrowGeo, arrowMat;

function makeArrowMesh() {
  const group = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 4), new THREE.MeshStandardMaterial({ color: 0x8a7048, roughness: 0.8 }));
  shaft.rotation.x = Math.PI / 2;
  group.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.1, 5), new THREE.MeshStandardMaterial({ color: 0x8a8f93, roughness: 0.35, metalness: 0.2 }));
  head.rotation.x = Math.PI / 2;
  head.position.z = 0.4;
  group.add(head);
  const feather = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.14), new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.9, side: THREE.DoubleSide }));
  feather.position.z = -0.28;
  feather.rotation.y = Math.PI / 2;
  group.add(feather);
  return group;
}

function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.vel.y -= 9.8 * dt;
    const prev = p.pos.clone();
    p.pos.addScaledVector(p.vel, dt);
    p.mesh.position.copy(p.pos);
    const look = p.pos.clone().add(p.vel);
    p.mesh.lookAt(look);

    let done = false;
    // animals
    for (const a of animals.list) {
      if (a.dead) continue;
      const cy = a.pos.y + a.species.height * 0.5;
      const d = Math.hypot(p.pos.x - a.pos.x, p.pos.y - cy, p.pos.z - a.pos.z);
      if (d < a.species.radius * 0.9 + 0.15) {
        const dmg = 32 + p.charge * 48;
        const killed = animals.damage(a, dmg, p.vel.clone().normalize());
        ui.flashHit();
        audio.hit(true);
        if (!killed) ui.notify('Стрела попала в цель!', 'good');
        done = true;
        break;
      }
    }
    if (!done && p.pos.y < terrain.heightAt(p.pos.x, p.pos.z) + 0.03) {
      // stick into the ground for a moment
      p.vel.set(0, 0, 0);
      p.stuck = (p.stuck || 0) + dt;
      if (p.stuck > 24) done = true;
    } else if (p.pos.y < 0.2) {
      done = true;
    }
    if (p.life <= 0) done = true;
    if (done) {
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
    }
  }
}

// ============================ viewmodel ============================
function buildViewmodel() {
  view.group = new THREE.Group();
  view.group.position.set(0.30, -0.33, -0.92);
  camera.add(view.group);
  view.hands = new THREE.Group();
  view.group.add(view.hands);

  const skin = new THREE.MeshStandardMaterial({ color: 0xc09070, roughness: 0.72, metalness: 0 });
  view.mats = {
    skin,
    wood: new THREE.MeshStandardMaterial({ map: textures.bark, color: 0xb08f68, roughness: 0.9 }),
    flint: new THREE.MeshStandardMaterial({ map: textures.rock, color: 0x8d9296, roughness: 0.35, metalness: 0.2 }),
    fiber: new THREE.MeshStandardMaterial({ color: 0x8a7a4a, roughness: 0.95 }),
    bow: new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.75 }),
    char: new THREE.MeshStandardMaterial({ color: 0x2f2922, roughness: 1 }),
  };

  // idle hands — forearm, palm and fingers, sized for a first-person view
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.34, 8), skin);
  forearm.position.set(0.055, -0.21, 0.16);
  forearm.rotation.set(1.05, 0.1, 0.18);
  view.hands.add(forearm);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.095, 0.07), skin);
  palm.position.set(0.015, -0.085, -0.03);
  palm.rotation.set(0.25, 0.1, 0.1);
  view.hands.add(palm);
  for (let i = 0; i < 3; i++) {
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.075, 5), skin);
    finger.position.set(-0.018 + i * 0.026, -0.055, -0.085);
    finger.rotation.x = 1.25;
    view.hands.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.06, 5), skin);
  thumb.position.set(0.052, -0.07, -0.045);
  thumb.rotation.set(0.5, 0, -0.9);
  view.hands.add(thumb);
  view.fist = () => {
    const f = new THREE.Group();
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.075), skin);
    f.add(p);
    for (let i = 0; i < 3; i++) {
      const fi = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.013, 0.06, 5), skin);
      fi.position.set(-0.016 + i * 0.024, -0.02, 0.04);
      fi.rotation.x = 1.35;
      f.add(fi);
    }
    return f;
  };

  refreshHeld();
}

function refreshHeld() {
  if (!view.group) return;
  if (view.itemGroup) { view.group.remove(view.itemGroup); view.itemGroup = null; }
  view.itemId = inventory?.equippedId() || null;
  if (view.torchLight) { view.torchLight.visible = false; }
  if (view.hands) view.hands.visible = !view.itemId;

  if (!view.itemId) return;
  const g = new THREE.Group();
  const M = view.mats;
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = false;
    g.add(m);
    return m;
  };

  if (view.itemId === 'knife') {
    add(new THREE.CylinderGeometry(0.022, 0.028, 0.24, 7), M.wood, 0, -0.02, 0, 0, 0, Math.PI / 2.4);
    add(new THREE.ConeGeometry(0.035, 0.3, 4), M.flint, 0.09, 0.1, 0, 0, 0, -0.75);
    add(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 8), M.fiber, -0.05, 0.05, 0, 0, 0, Math.PI / 2.4);
  } else if (view.itemId === 'axe') {
    add(new THREE.CylinderGeometry(0.024, 0.03, 0.62, 7), M.wood, 0, 0.0, 0, 0, 0, Math.PI / 2.15);
    const head = add(new THREE.BoxGeometry(0.24, 0.1, 0.07), M.flint, 0.14, 0.2, 0);
    head.rotation.z = -0.2;
    add(new THREE.CylinderGeometry(0.032, 0.032, 0.1, 8), M.fiber, 0.06, 0.16, 0, 0, 0, Math.PI / 2.2);
  } else if (view.itemId === 'spear') {
    add(new THREE.CylinderGeometry(0.018, 0.026, 1.6, 7), M.wood, 0, 0.08, -0.3, Math.PI / 2.05, 0, 0);
    add(new THREE.ConeGeometry(0.035, 0.24, 6), M.flint, 0, 0.13, -1.06, Math.PI / 2, 0, 0);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 8), M.fiber, 0, 0.12, -0.9, Math.PI / 2, 0, 0);
  } else if (view.itemId === 'bow') {
    const limb = new THREE.TorusGeometry(0.44, 0.024, 6, 24, Math.PI);
    const bow = add(limb, M.bow, -0.02, 0.1, -0.2, 0, Math.PI / 2, Math.PI / 2.1);
    bow.scale.set(1, 1.3, 1);
    add(new THREE.CylinderGeometry(0.032, 0.032, 0.19, 8), M.fiber, -0.02, 0.1, -0.2, 0, 0, Math.PI / 2.1);
    // string
    const strGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -0.46, -0.2), new THREE.Vector3(0, 0.02, -0.06), new THREE.Vector3(0, 0.58, -0.2),
    ]);
    g.add(new THREE.Line(strGeo, new THREE.LineBasicMaterial({ color: 0xd8d2c0, transparent: true, opacity: 0.8 })));
    bow.position.set(0.0, -0.06, -0.16);
  } else if (view.itemId === 'torch') {
    add(new THREE.CylinderGeometry(0.022, 0.032, 0.62, 7), M.char, 0.02, 0.06, -0.02, 0.5, 0, 0.18);
    add(new THREE.CylinderGeometry(0.042, 0.028, 0.2, 7), M.fiber, 0.075, 0.35, -0.16, 0.4, 0, 0.16);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: textures.flame, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      opacity: 0.8, color: 0xffc27a, toneMapped: true,
    }));
    flame.position.set(0.08, 0.44, -0.17);
    flame.scale.setScalar(0.16);
    g.add(flame);
    view.torchFlame = flame;
    const light = new THREE.PointLight(0xffb070, 4.5, 16, 1.6);
    light.position.set(0.08, 0.46, -0.14);
    g.add(light);
    view.torchLight = light;
    if (!(view.itemId === 'torch' && (view.torchBurn || 0) > 0)) view.torchBurn = 260;
  }

  if (view.fist) {
    const grips = {
      knife: [-0.02, -0.02, 0.02], axe: [0.0, 0.02, 0.04], spear: [0.0, 0.08, 0.18],
      bow: [-0.02, -0.03, -0.06], torch: [0.0, 0.02, 0.04],
    };
    const gp = grips[view.itemId];
    if (gp) {
      const f = view.fist();
      f.position.set(gp[0], gp[1], gp[2]);
      f.rotation.set(0.3, 0.2, 0.4);
      g.add(f);
    }
  }
  view.itemGroup = g;
  view.group.add(g);
  if (state._lastEquip !== view.itemId) {
    state._lastEquip = view.itemId;
    if (view.itemId === 'torch') {
      state.torchOn = false;
      setTimeout(() => ui.notify('Факел в руке. Нажмите F, чтобы зажечь его.', ''), 60);
    } else if (view.itemId === 'bow') {
      setTimeout(() => ui.notify('Лук: зажмите ЛКМ, чтобы натянуть, отпустите — выстрел.', ''), 60);
    } else if (view.itemId === 'spear' || view.itemId === 'axe' || view.itemId === 'knife') {
      setTimeout(() => ui.notify('Оружие в руке. ЛКМ — удар.', ''), 60);
    }
  }
  if (view.torchLight) view.torchLight.visible = state.torchOn;
}

function toggleTorch() {
  if (view.itemId !== 'torch') {
    ui.notify('В руке нет факела. Смастерите его (C) и возьмите в руку.', '');
    return;
  }
  state.torchOn = !state.torchOn;
  if (view.torchLight) view.torchLight.visible = state.torchOn;
  if (view.torchFlame) view.torchFlame.visible = state.torchOn;
  ui.notify(state.torchOn ? 'Факел зажжён.' : 'Факел потушен.', '');
}

function animateViewmodel(dt) {
  if (!view.group) return;
  const speed = Math.hypot(player.velocity.x, player.velocity.z);
  const t = performance.now() * 0.001;
  const bob = Math.sin(player.bob) * Math.min(1, speed / 4) * 0.02;
  const sway = Math.cos(player.bob * 0.5) * Math.min(1, speed / 4) * 0.015;

  view.group.position.x = 0.30 + sway + Math.sin(t * 0.9) * 0.004;
  view.group.position.y = -0.33 + bob + Math.sin(t * 1.3) * 0.003 - (state.aiming ? 0.03 : 0);
  view.group.position.z = -0.92 + (state.aiming ? 0.12 : 0);

  if (state.swingT > 0) {
    state.swingT = Math.max(0, state.swingT - dt * 4.5);
    const s = Math.sin((1 - state.swingT) * Math.PI);
    view.group.rotation.x = -s * 1.1;
    view.group.rotation.z = s * 0.5;
    view.group.position.z += -s * 0.12;
  } else {
    view.group.rotation.x += (0 - view.group.rotation.x) * Math.min(1, dt * 10);
    view.group.rotation.z += (0 - view.group.rotation.z) * Math.min(1, dt * 10);
  }

  if (state.drawing) {
    state.bowDraw = Math.min(1, state.bowDraw + dt / 1.1);
    view.group.position.z += state.bowDraw * 0.06;
    view.group.rotation.y = -state.bowDraw * 0.1;
  } else {
    view.group.rotation.y += (0 - view.group.rotation.y) * Math.min(1, dt * 8);
  }

  if (view.itemId === 'torch' && view.torchFlame) {
    const flick = 0.9 + Math.sin(t * 19) * 0.1 + Math.random() * 0.08;
    view.torchFlame.visible = state.torchOn;
    view.torchFlame.scale.setScalar(0.155 * flick);
    if (view.torchLight && state.torchOn) {
      view.torchLight.intensity = 4.8 * flick;
      view.torchBurn -= dt;
      if (view.torchBurn <= 0) {
        inventory.remove('torch', 1);
        ui.notify('Факел догорел.', 'warn');
        refreshHeld();
      }
    }
  }
}

// ============================ loop ============================
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  dt = Math.min(dt, 0.05);
  elTime += dt;
  gradePass.uniforms.uTime.value = elTime;

  if (state.mode === 'cinematic' || state.mode === 'loading' || !terrain) {
    updateCinematic(dt);
    composer.render();
    return;
  }

  if (state.mode === 'playing' || state.mode === 'sleeping') {
    updateGame(dt);
  } else if (state.mode === 'panel' || state.mode === 'paused') {
    // world time frozen; only ambient visuals keep breathing
    sky.update(0, camera, player.position);
    vegetation.windUniforms.uTime.value += dt;
  }

  ui.tick(dt);
  animateViewmodel(dt);
  if (!state.noRender) composer.render();
}

function updateCinematic(dt) {
  cinematicT += dt;
  if (!terrain || !sky) return;
  const ang = cinematicT * 0.05;
  const cx = riverX(0) + Math.sin(ang) * 26;
  const cz = Math.cos(ang) * 26;
  const cy = terrain.heightAt(cx, cz) + 5.5 + Math.sin(cinematicT * 0.2) * 0.6;
  camera.position.set(cx, cy, cz);
  camera.lookAt(riverX(-10), WATER_Y + 2.4, -10);
  camera.fov = 55;
  camera.updateProjectionMatrix();
  sky.update(dt * 2, camera, camera.position);
  terrain.updateWater(elTime, sky.sun);
  vegetation.update(dt, camera.position, sky.nightFactor, camera);
}

function updateGame(dt) {
  const sleeping = state.mode === 'sleeping';
  let worldDt = dt;

  if (sleeping) {
    const s = state.sleep;
    s.t += dt;
    const k = Math.min(1, s.t / s.duration);
    const eased = k * k * (3 - 2 * k);
    const raw = s.startHour + s.hours * eased;
    const hour = raw % 24;
    if (!s.wrapped && raw >= 24) { s.wrapped = true; sky.day += 1; }
    sky.hour = hour;
    sky.updateSun();
    worldDt = Math.min(0.06, dt) * 12;
    if (k >= 1) {
      endSleep();
      return;
    }
  } else {
    state.gameHours += dt * 24 / sky.dayLength;
    if (state.attackCd > 0) state.attackCd -= dt;
  }

  const nearFire = structures.nearAnyFire(player.position, 7.0);
  const airTemp = vitals.airTemperature(sky.hour, sky.nightFactor);
  const shelter = structures.list.find((s) => s.kind === 'shelter' && s.group.position.distanceTo(player.position) < 3.2);

  if (inventory) player.weightRatio = inventory.maxWeight ? inventory.weight() / inventory.maxWeight : 0;
  if (!sleeping) {
    player.update(dt);
  }

  const wetRate = player.inWater > 1.0 ? 34 : player.inWater > 0.15 ? 11 : (weather.isRaining ? 3.2 * weather.rain : 0);
  vitals.update(worldDt, {
    airTemp: airTemp - weather.rain * 2.2 - weather.cloud * 1.2,
    night: sky.nightFactor,
    nearFire,
    wetRate,
    sprinting: player.sprinting,
    sleeping,
    sheltered: !!shelter,
  });

  if (vitals.dead && state.mode !== 'dead') {
    state.mode = 'dead';
    player.enabled = false;
    player.releaseLock();
    ui.setHint(null);
    ui.showDeath(vitals.deathCause, {
      time: state.gameHours,
      days: sky.day,
      distance: vitals.stats.distance,
      fires: state.firesBuilt,
      kills: state.kills,
      eaten: vitals.stats.eaten,
    });
    return;
  }

  weather.update(sleeping ? 0 : dt, player.position, 0.4);
  sky.overcast = weather.cloud * 0.85 + weather.rain * 0.15;
  sky.update(sleeping ? 0 : dt, camera, player.position);
  terrain.updateWater(elTime, sky.sun);
  vegetation.update(dt, player.position, sky.nightFactor, camera);
  structures.update(dt, player.position, 0.3);
  animals.update(sleeping ? 0 : dt, player.position, sky.nightFactor, nearFire, sky.hour);
  updateProjectiles(dt);

  if (!sleeping) {
    buildInteractionTarget();
    updateObjectives();
  }

  // torch proximity light from campfires handled by scene lights
  const fireInfo = structures.nearestFire(player.position);
  audio.update(dt, {
    night: sky.nightFactor,
    fireDist: fireInfo.fire ? fireInfo.dist : 99,
    waterDist: Math.max(0, Math.abs(player.position.x - riverX(player.position.z))),
    windLevel: 0.4 + Math.sin(elTime * 0.1) * 0.2,
    health: vitals.health,
    stamina: vitals.stamina,
    moving: Math.hypot(player.velocity.x, player.velocity.z) > 1,
    rain: weather.rain,
  });

  ui.updateHUD(vitals, sky, player.yaw, inventory.equippedId());
  if (sleeping) {
    ui.setHint(null);
    ui.flashDamage(0);
  }
}

function updateObjectives() {
  const o = objectives[state.objectiveIndex];
  if (!o) return;
  if (o.check()) {
    ui.notify(`Задача выполнена: ${o.title}`, 'good');
    ui.setObjective(o.text(), true);
    state.objectiveIndex++;
    const next = objectives[state.objectiveIndex];
    if (next) setTimeout(() => ui.setObjective(next.text()), 1600);
    else setTimeout(() => ui.setObjective('Вы выжили. Тайга приняла вас.', true), 1600);
  }
}

// ============================ boot ============================
document.getElementById('start-bg').style.display = 'none';
init().catch((err) => {
  console.error(err);
  ui.showLoading('Ошибка: ' + err.message, 0);
  document.getElementById('loading-text').textContent = 'Ошибка запуска: ' + err.message;
});
