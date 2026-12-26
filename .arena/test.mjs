// Headless-проверка игровой логики (без WebGL): нужен только stub document для CanvasTexture.
globalThis.document = {
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => new Proxy({}, { get: (t, p) => (p === 'canvas' ? {} : () => {}) }),
  }),
};

const THREE = await import('three');
const { Terrain } = await import('../src/terrain.js');
const { Player } = await import('../src/player.js');
const { TimeField } = await import('../src/timefield.js');
const { Level } = await import('../src/level.js');

const scene = new THREE.Scene();
const terrain = new Terrain(scene);
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 600);
const player = new Player(camera, terrain);
player.respawn();
const tf = new TimeField(scene);
const level = new Level(scene, terrain);

let pass = 0, fail = 0;
const check = (name, cond) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name); } };

// --- 1. W двигает ВПЕРЁД (вдоль направления взгляда) ---
{
  player.reset();
  const yaw0 = player.yaw;
  const fx = -Math.sin(yaw0), fz = -Math.cos(yaw0);
  const x0 = player.pos.x, z0 = player.pos.z;
  player.keys['KeyW'] = true;
  for (let i = 0; i < 60; i++) player.update(1 / 60);
  player.keys['KeyW'] = false;
  const dx = player.pos.x - x0, dz = player.pos.z - z0;
  const dot = dx * fx + dz * fz;
  check('W движет вперёд по направлению взгляда (dot>0)', dot > 1);
  // S — назад
  const x1 = player.pos.x, z1 = player.pos.z;
  player.keys['KeyS'] = true;
  for (let i = 0; i < 60; i++) player.update(1 / 60);
  player.keys['KeyS'] = false;
  const dot2 = (player.pos.x - x1) * fx + (player.pos.z - z1) * fz;
  check('S движет назад (dot<0)', dot2 < -1);
}

// --- 2. деформация поднимает поверхность, рейкаст и кривизна работают ---
{
  const before = terrain.sampleHeight(12, 0); // дно расщелины
  for (let i = 0; i < 90; i++) terrain.deform(12, 0, 5.5, 26 / 60);
  const after = terrain.sampleHeight(12, 0);
  check('deform поднимает расщелину', after > before + 10);
  const hit = terrain.raycast(new THREE.Vector3(0, 20, 10), new THREE.Vector3(0, -1, 0), 100);
  check('raycast находит поверхность', !!hit && hit.y > -1 && hit.y < 5);
  const k = terrain.curvatureAt(0, 0);
  check('кривизна — конечное число', Number.isFinite(k));
  const kBump = (() => { terrain.deform(0, 0, 4, 15); terrain.geo.computeVertexNormals(); return terrain.curvatureAt(0, 0); })();
  check('кривизна меняется после бугра', Math.abs(kBump - k) > 1e-6);
  terrain.reset();
}

// --- 3. основной цикл: призрак держит плиту A, игрок добегает до B -> портал открывается ---
{
  let t = 0;
  const dt = 1 / 60;
  // игрок стоит на плите A 4 секунды
  player.pos.set(-28, terrain.sampleHeight(-28, -14), -14);
  player.yaw = 0;
  for (let i = 0; i < 240; i++) {
    t += dt;
    player.update(dt);
    tf.record(t, player);
    tf.update(dt, t, level.plates, terrain);
    level.update(dt, t, player);
  }
  check('игрок стоит на плите A -> она активна', level.plates[0].active === true);
  const rw = tf.rewind(t, player);
  check('rewind сработал', rw === true);
  check('после rewind призрак активен', tf.ghostActive());
  // бежим к плите B (эмулируем движение напрямую)
  let unlockedAt = -1;
  for (let i = 0; i < 8.5 * 60; i++) {
    t += dt;
    const dx = -28 - player.pos.x, dz = 14 - player.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.01) {
      const s = Math.min(9 * dt, d);
      player.pos.x += (dx / d) * s;
      player.pos.z += (dz / d) * s;
      player.pos.y = terrain.sampleHeight(player.pos.x, player.pos.z);
    }
    player.update(dt);
    tf.record(t, player);
    tf.update(dt, t, level.plates, terrain);
    level.update(dt, t, player);
    if (level.unlocked && unlockedAt < 0) { unlockedAt = i / 60; break; }
  }
  check('призрак держал плиту A во время перемотки', level.plates[0].active === true || unlockedAt > 0);
  check('портал открылся (обе плиты одновременно)', level.unlocked === true);
  console.log('  портал открылся через ~' + unlockedAt.toFixed(1) + ' с после rewind');

  // --- 4. победа: игрок заходит в открытый портал ---
  const px = level.portal.x, pz = level.portal.z;
  player.pos.set(px, terrain.sampleHeight(px, pz), pz);
  level.update(dt, t, player);
  check('вход в открытый портал = победа', level.won === true);

  // --- 5. осколок собирается при приближении ---
  level.reset();
  player.pos.set(18, terrain.sampleHeight(18, -18), -18);
  level.update(dt, t, player);
  check('осколок собран', level.collectedShards === 1);
}

console.log(`\nИТОГ: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
