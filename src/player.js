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
    this.bobPhase = 0;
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
    this.bobPhase = 0;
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
    const sprinting = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    const speed = sprinting ? 13 : 9;
    const f = { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; // вперёд
    const r = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };  // вправо
    let mx = 0, mz = 0;
    if (this.keys['KeyW']) mz += 1;  // W — вперёд
    if (this.keys['KeyS']) mz -= 1;  // S — назад
    if (this.keys['KeyA']) mx -= 1;  // A — влево
    if (this.keys['KeyD']) mx += 1;  // D — вправо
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

    // камера: head-bob, крен при стрейфе, FOV-рывок при беге
    const moving = len > 0;
    const sprint = sprinting && moving;
    if (this.onGround && moving) this.bobPhase += dt * (sprint ? 12 : 8.5);
    const bob = Math.sin(this.bobPhase * 2) * 0.055;
    this.camera.position.set(this.pos.x, this.pos.y + this.eyeHeight + bob, this.pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = Math.sin(this.bobPhase) * 0.006 - mx * 0.018;
    const targetFov = sprint ? 82 : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }
  }
}
