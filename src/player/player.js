import * as THREE from 'three';
import { clamp, smoothstep } from '../utils/noise.js';

const WATER_Y = 1.0;

export class Player {
  constructor({ camera, terrain, vegetation, vitals, dom, spawn }) {
    this.camera = camera;
    this.terrain = terrain;
    this.vegetation = vegetation;
    this.vitals = vitals;
    this.dom = dom;

    this.position = new THREE.Vector3(spawn.x, spawn.y, spawn.z);
    this.velocity = new THREE.Vector3();
    this.yaw = spawn.yaw ?? 0;
    this.pitch = -0.02;
    this.height = 1.78;
    this.eyeHeight = 1.66;
    this.radius = 0.36;
    this.onGround = true;
    this.crouching = false;
    this.sprinting = false;
    this.swimming = false;
    this.inWater = 0;

    this.keys = new Set();
    this.locked = false;
    this.enabled = false;
    this.lookEnabled = false;
    this.hasLockedEver = false;
    this.bob = 0;
    this.bobAmt = 0;
    this.landDip = 0;
    this.shake = 0;
    this.fov = 68;
    this.sensitivity = 0.0021;
    this.stepTimer = 0;
    this.fallStart = this.position.y;
    this.falling = false;
    this.lightLevel = 0;
    this.aiming = false;
    this.weightRatio = 0;

    this.callbacks = {
      footstep: () => {},
      splash: () => {},
      land: () => {},
      jump: () => {},
      damage: () => {},
      swim: () => {},
    };

    this._bind();
  }

  _bind() {
    this._onKeyDown = (e) => {
      if (!this.enabled) return;
      const code = e.code;
      if (['Space', 'Tab', 'KeyE', 'KeyC', 'KeyF', 'KeyQ', 'KeyM', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(code)) e.preventDefault();
      this.keys.add(code);
      if (code === 'Space' && this.enabled) this.tryJump();
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onMouseMove = (e) => {
      if (!this.lookEnabled) return;
      // works with pointer lock, and as a fallback when the browser blocks it
      if (!this.locked && !(e.buttons || this.alwaysLook)) return;
      const sens = this.sensitivity * (this.aiming ? 0.55 : 1);
      this.yaw -= (e.movementX || 0) * sens;
      this.pitch -= (e.movementY || 0) * sens;
      this.pitch = clamp(this.pitch, -1.45, 1.45);
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.dom;
      if (this.locked) this.hasLockedEver = true;
      this.callbacks.lockchange?.(this.locked);
    });
  }

  requestLock() {
    if (!this.dom.requestPointerLock) return;
    try {
      const p = this.dom.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* ignore */ }
  }

  releaseLock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  addShake(v) { this.shake = Math.min(1.6, this.shake + v); }

  tryJump() {
    if (!this.onGround || this.swimming) return;
    if (this.vitals.stamina < 5) return;
    this.velocity.y = 4.6;
    this.onGround = false;
    this.vitals.useStamina(3.5);
    this.falling = true;
    this.fallStart = this.position.y;
    this.callbacks.jump();
  }

  get eyePosition() {
    return this.camera.position;
  }

  forwardVector(target = new THREE.Vector3()) {
    return target.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)).normalize();
  }

  groundHeight() {
    return this.terrain.heightAt(this.position.x, this.position.z);
  }

  update(dt) {
    const v = this.vitals;
    const keys = this.keys;
    const forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const wantCrouch = keys.has('ControlLeft') || keys.has('ControlRight');

    this.crouching = wantCrouch;
    const ground = this.groundHeight();
    const depth = WATER_Y - ground;
    this.inWater = clamp(depth, 0, 2);

    if (depth > 1.05) this.swimming = true;
    else if (depth <= 0.8) this.swimming = false;

    this.sprinting = this.enabled && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && forward > 0 && !this.crouching && v.canSprint() && !this.swimming;

    let speed = this.crouching ? 1.35 : this.sprinting ? 5.6 : 3.25;
    // heavy pack slows you down (over 55% of the weight limit)
    const overload = clamp((this.weightRatio - 0.55) / 0.45, 0, 1);
    speed *= 1 - 0.22 * overload;
    speed *= v.speedFactor();
    if (this.swimming) speed = 1.55;
    else if (depth > 0.15) speed *= 1 - clamp(depth, 0, 1) * 0.42;
    if (this.inWater > 0.1 && !this.swimming) {
      // wading is tiring
      v.useStamina(dt * 1.2);
    }

    // stamina
    if (this.sprinting && (Math.abs(forward) + Math.abs(strafe)) > 0) {
      v.useStamina(dt * 8.5);
    } else if (this.swimming) {
      v.useStamina(dt * 2.2);
    } else if (!this.enabled || (forward === 0 && strafe === 0)) {
      v.regainStamina(dt * (this.crouching ? 12 : 9.5));
    } else {
      v.regainStamina(dt * 3.4);
    }

    const yawSin = Math.sin(this.yaw), yawCos = Math.cos(this.yaw);
    const wishX = -yawSin * forward + yawCos * strafe;
    const wishZ = -yawCos * forward - yawSin * strafe;
    const wishLen = Math.hypot(wishX, wishZ);

    // steep slope blocks movement
    let slopeBlock = 1;
    if (wishLen > 0.01) {
      const nx = this.position.x + (wishX / wishLen) * 0.8;
      const nz = this.position.z + (wishZ / wishLen) * 0.8;
      const slope = this.terrain.slopeAt(nx, nz);
      if (slope > 0.55) slopeBlock = clamp(1 - (slope - 0.55) * 3.0, 0, 1);
    }

    const targetX = wishLen > 0 ? (wishX / wishLen) * speed * slopeBlock : 0;
    const targetZ = wishLen > 0 ? (wishZ / wishLen) * speed * slopeBlock : 0;
    const accel = this.onGround || this.swimming ? 12 : 3.2;
    const a = 1 - Math.exp(-accel * dt);
    this.velocity.x += (targetX - this.velocity.x) * a;
    this.velocity.z += (targetZ - this.velocity.z) * a;

    // gravity
    if (this.swimming) {
      this.velocity.y += ((WATER_Y - 1.24) - this.position.y) * 8 * dt - this.velocity.y * 3 * dt;
      this.onGround = false;
    } else {
      this.velocity.y -= 18.5 * dt;
    }

    // integrate
    const prevY = this.position.y;
    const prevX = this.position.x, prevZ = this.position.z;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += this.velocity.y * dt;

    // collisions with trunks & boulders
    this._resolveCollisions();

    const g2 = this.groundHeight();
    if (!this.swimming) {
      if (this.position.y <= g2) {
        const impact = -this.velocity.y;
        const fallDist = this.fallStart - g2;
        this.position.y = g2;
        if (!this.onGround && this.falling) {
          const hard = fallDist > 3.0 || impact > 7;
          if (hard) {
            const dmg = clamp((fallDist - 2.6) * 6.4, 0, 85);
            if (dmg > 1) {
              v.damage(dmg, 'Падение');
              this.addShake(clamp(dmg / 40, 0, 1.2));
              this.callbacks.damage(dmg, 'fall');
              if (dmg > 16) v.addBleeding(0.25);
            }
          }
          this.landDip = clamp(impact / 22, 0, 0.22);
          this.callbacks.land(impact);
          this.falling = false;
        }
        this.velocity.y = 0;
        this.onGround = true;
        this.fallStart = this.position.y;
      } else {
        if (this.onGround && this.velocity.y <= 0 && this.position.y - g2 > 0.05) {
          // walked off a ledge
        }
        this.onGround = false;
        if (!this.falling) { this.falling = true; this.fallStart = Math.max(prevY, this.position.y); }
        this.fallStart = Math.max(this.fallStart, this.position.y);
      }
    } else {
      this.onGround = false;
      this.falling = false;
    }

    // keep inside the world
    const lim = 218;
    this.position.x = clamp(this.position.x, -lim, lim);
    this.position.z = clamp(this.position.z, -lim, lim);

    // distance stat
    v.stats.distance += Math.hypot(this.position.x - prevX, this.position.z - prevZ);

    // footsteps
    const hSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.onGround && hSpeed > 0.6 && this.enabled) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        const interval = this.sprinting ? 0.33 : this.crouching ? 0.72 : 0.48;
        this.stepTimer = interval;
        const slope = this.terrain.slopeAt(this.position.x, this.position.z);
        const surface = this.inWater > 0.15 ? 'water' : slope > 0.34 ? 'rock' : 'grass';
        this.callbacks.footstep(surface, this.sprinting ? 1 : 0.62);
      }
    } else {
      this.stepTimer = 0;
    }

    // camera
    this._updateCamera(dt, hSpeed);
  }

  _resolveCollisions() {
    const grid = this.vegetation.colliderGrid;
    const cell = 6;
    const cx = Math.floor(this.position.x / cell), cz = Math.floor(this.position.z / cell);
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
      for (let iz = cz - 1; iz <= cz + 1; iz++) {
        const list = grid.get(`${ix},${iz}`);
        if (!list) continue;
        for (const c of list) {
          const dx = this.position.x - c.x;
          const dz = this.position.z - c.z;
          const min = c.r + this.radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < min * min && d2 > 1e-6) {
            const d = Math.sqrt(d2);
            const push = (min - d);
            this.position.x += (dx / d) * push;
            this.position.z += (dz / d) * push;
          }
        }
      }
    }
  }

  _updateCamera(dt, hSpeed) {
    const moving = hSpeed > 0.4 && this.onGround;
    this.bobAmt += ((moving ? (this.sprinting ? 1.5 : 1) : 0) - this.bobAmt) * Math.min(1, dt * 7);
    this.bob += dt * (this.sprinting ? 11 : 7.4) * (moving ? 1 : 0);
    this.landDip *= Math.exp(-dt * 8);
    this.shake *= Math.exp(-dt * 4.5);

    const bobY = Math.sin(this.bob * 2) * 0.028 * this.bobAmt + Math.sin(this.bob) * 0.012 * this.bobAmt;
    const bobX = Math.cos(this.bob) * 0.018 * this.bobAmt;
    const shakeX = (Math.random() - 0.5) * this.shake * 0.05;
    const shakeY = (Math.random() - 0.5) * this.shake * 0.05;
    const breath = Math.sin(performance.now() * 0.0016) * 0.008;
    const coldShiver = (this.vitals.temp < 35.4 ? 1 : 0) * (Math.random() - 0.5) * 0.006;

    const eyeH = (this.crouching ? 1.18 : this.eyeHeight) - this.landDip;
    this.camera.position.set(
      this.position.x + bobX + shakeX,
      this.position.y + eyeH + bobY + breath + shakeY + coldShiver,
      this.position.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw + (Math.random() - 0.5) * this.shake * 0.012;
    this.camera.rotation.x = this.pitch + (Math.random() - 0.5) * this.shake * 0.012;
    this.camera.rotation.z = Math.sin(this.bob) * 0.006 * this.bobAmt + (Math.random() - 0.5) * this.shake * 0.01;

    let targetFov = this.sprinting ? 73 : this.crouching ? 66 : 68;
    if (this.aiming) targetFov = 52;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 4);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
  }

  applySpawn(spawn) {
    this.position.set(spawn.x, spawn.y, spawn.z);
    this.velocity.set(0, 0, 0);
    this.yaw = spawn.yaw ?? 0;
    this.pitch = -0.02;
    this.keys.clear();
    this.falling = false;
    this.fallStart = spawn.y;
  }
}
