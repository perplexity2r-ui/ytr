import * as THREE from 'three';

// ---------- Игрок: камера от первого лица + физика ----------
export class Player {
  constructor(camera, terrain) {
    this.camera = camera;
    this.terrain = terrain;
    this.spawn = new THREE.Vector3(0, 0, 10);
    this.spawnYaw = Math.PI / 2; // смотрим в сторону -x (к расщелине и порталу)
    this.pos = this.spawn.clone();
    this.vel = new THREE.Vector3();
    this.yaw = this.spawnYaw;
    this.pitch = 0;
    this.lookDX = 0;
    this.lookDY = 0;
    this.onGround = true;
    this.keys = Object.create(null);
    this.eyeHeight = 1.6;
    this.radius = 0.4;
    this.respawnCount = 0;
  }

  respawn() {
    this.pos.copy(this.spawn);
    this.pos.y = this.terrain.sampleHeight(this.pos.x, this.pos.z);
    this.vel.set(0, 0, 0);
    this.yaw = this.spawnYaw;
    this.pitch = 0;
    this.respawnCount++;
  }

  reset() {
    this.respawn();
    this.respawnCount = 0;
  }

  addLook(dx, dy) {
    this.lookDX += dx;
    this.lookDY += dy;
  }

  update(dt) {
    // поворот
    const sens = 0.0024;
    this.yaw -= this.lookDX * sens;
    this.pitch -= this.lookDY * sens;
    const lim = 1.55;
    if (this.pitch > lim) this.pitch = lim;
    if (this.pitch < -lim) this.pitch = -lim;
    this.lookDX = 0;
    this.lookDY = 0;

    // стрелки — запасной поворот
    if (this.keys['ArrowLeft']) this.yaw += 1.9 * dt;
    if (this.keys['ArrowRight']) this.yaw -= 1.9 * dt;

    // движение (аркадное, сразу со скоростью)
    const speed = this.keys['ShiftLeft'] || this.keys['ShiftRight'] ? 13 : 9;
    const f = { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
    const r = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
    let mx = 0, mz = 0;
    if (this.keys['KeyW']) mz -= 1;
    if (this.keys['KeyS']) mz += 1;
    if (this.keys['KeyA']) mx -= 1;
    if (this.keys['KeyD']) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len > 0) {
      mx /= len; mz /= len;
      this.vel.x = (f.x * mz + r.x * mx) * speed;
      this.vel.z = (f.z * mz + r.z * mx) * speed;
    } else {
      this.vel.x = 0;
      this.vel.z = 0;
    }

    // гравитация и прыжок
    this.vel.y -= 24 * dt;
    if (this.keys['Space'] && this.onGround) {
      this.vel.y = 9;
      this.onGround = false;
    }

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;

    // столкновение с поверхностью
    const g = this.terrain.sampleHeight(this.pos.x, this.pos.z);
    if (this.pos.y <= g) {
      this.pos.y = g;
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // падение в пустоту
    if (this.pos.y < -25) this.respawn();

    // камера
    this.camera.position.set(this.pos.x, this.pos.y + this.eyeHeight, this.pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0;
  }
}
