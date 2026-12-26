// Эмпирическая проверка: движется ли игрок туда, КУДА СМОТРИТ КАМЕРА (getWorldDirection).
globalThis.document = {
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => new Proxy({}, { get: (t, p) => (p === 'canvas' ? {} : () => {}) }),
  }),
};
const THREE = await import('three');
const { Terrain } = await import('../src/terrain.js');
const { Player } = await import('../src/player.js');

const scene = new THREE.Scene();
const terrain = new Terrain(scene);
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 600);
const player = new Player(camera, terrain);
player.respawn();

const dir = new THREE.Vector3();
let pass = 0, fail = 0;
for (const yaw of [0, 0.7, Math.PI / 2, Math.PI, -2.1]) {
  for (const key of ['KeyW', 'KeyS']) {
    player.reset();
    player.yaw = yaw;
    player.pitch = 0;
    const x0 = player.pos.x, z0 = player.pos.z;
    player.keys[key] = true;
    for (let i = 0; i < 30; i++) player.update(1 / 60);
    player.keys[key] = false;
    camera.getWorldDirection(dir); // куда реально смотрит камера после update
    const dx = player.pos.x - x0, dz = player.pos.z - z0;
    const dot = dx * dir.x + dz * dir.z;
    const wantForward = key === 'KeyW';
    const ok = wantForward ? dot > 0.5 : dot < -0.5;
    console.log(`${ok ? 'PASS' : 'FAIL'} yaw=${yaw.toFixed(2)} ${key}: dot=${dot.toFixed(2)} (dir=${dir.x.toFixed(2)},${dir.z.toFixed(2)})`);
    ok ? pass++ : fail++;
  }
}
console.log(`ИТОГ: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
