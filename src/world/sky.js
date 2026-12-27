import * as THREE from 'three';
import { clamp, smoothstep, lerp } from '../utils/noise.js';

const C = (hex) => new THREE.Color(hex);

const DAY = {
  zenith: C('#1d4f92'),
  horizon: C('#93b3c2'),
  sun: C('#fff3de'),
  fog: C('#a9bcc0'),
  cloudLit: C('#ffffff'),
  cloudDark: C('#7c8b98'),
};
const SUNSET = {
  zenith: C('#2b3f6b'),
  horizon: C('#e59a5c'),
  sun: C('#ff8a3c'),
  fog: C('#c2a189'),
  cloudLit: C('#ffcf9a'),
  cloudDark: C('#5d5a6e'),
};
const NIGHT = {
  zenith: C('#04070f'),
  horizon: C('#0a1420'),
  sun: C('#7f9bc8'),
  fog: C('#0a121a'),
  cloudLit: C('#26313e'),
  cloudDark: C('#0b1018'),
};

export class SkySystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.hour = 7.2;
    this.dayLength = 14 * 60; // real seconds for a full cycle
    this.day = 1;
    this.sunDir = new THREE.Vector3(0.4, 0.7, -0.3).normalize();
    this.moonDir = new THREE.Vector3(-0.4, -0.7, 0.3).normalize();
    this.sun = {
      dir: this.sunDir,
      color: new THREE.Color(1, 0.95, 0.9),
      intensity: 2.6,
      horizonColor: new THREE.Color(0.6, 0.72, 0.8),
      fogColor: new THREE.Color(0.66, 0.73, 0.75),
      fogDensity: 0.0034,
      nightFactor: 0,
      dayFactor: 1,
    };
    this._buildSky();
    this._buildLights();
    this._envTimer = 0;
    this._lastEnvSunY = 99;
    this._pmrem = renderer ? new THREE.PMREMGenerator(renderer) : null;
    this._envRT = null;
    this._skyScene = new THREE.Scene();
    this._skyForEnv = new THREE.Mesh(this.skyMesh.geometry, this.skyMat);
    this._skyScene.add(this._skyForEnv);
  }

  _buildSky() {
    const geo = new THREE.SphereGeometry(1400, 48, 32);
    this.uniforms = {
      uSunDir: { value: new THREE.Vector3() },
      uMoonDir: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSunColor: { value: new THREE.Color() },
      uCloudLit: { value: new THREE.Color() },
      uCloudDark: { value: new THREE.Color() },
      uNight: { value: 0 },
      uSunDisc: { value: new THREE.Color(1, 0.95, 0.85) },
      uSunset: { value: 0 },
      uCloudCover: { value: 0.54 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main(){
          vDir = normalize(position);
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww; // push to far plane
        }`,
      fragmentShader: /* glsl */`
        precision highp float;
        varying vec3 vDir;
        uniform vec3 uSunDir, uMoonDir;
        uniform vec3 uZenith, uHorizon, uSunColor, uCloudLit, uCloudDark, uSunDisc;
        uniform float uTime, uNight, uSunset, uCloudCover;

        float hash(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
        float hash3(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float vnoise(vec2 p){
          vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          float a=hash(i), b=hash(i+vec2(1,0)), c=hash(i+vec2(0,1)), d=hash(i+vec2(1,1));
          return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
        }
        float fbm(vec2 p){
          float s=0.0, a=0.5;
          for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= 0.5; }
          return s;
        }
        float stars(vec2 uv, float cells, float thresh){
          vec2 p = uv * cells;
          vec2 i = floor(p), f = fract(p);
          float best = 8.0;
          for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
            vec2 g = vec2(float(x), float(y));
            vec2 o = vec2(hash(i+g), hash(i+g+19.7));
            float d = length(f - g - o);
            best = min(best, d);
          }
          float s = smoothstep(0.055, 0.0, best);
          float bright = hash(i + 3.3);
          return s * step(thresh, bright) * (0.4 + bright * 0.9);
        }

        void main(){
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y, -0.15, 1.0);
          float up = clamp(dir.y, 0.0, 1.0);

          // base atmospheric gradient
          float t = pow(1.0 - up, 2.4);
          vec3 col = mix(uZenith, uHorizon, clamp(t, 0.0, 1.0));

          // horizon warm band on sun side
          float sunAz = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
          float band = pow(1.0 - up, 7.0) * pow(sunAz, 2.2) * uSunset;
          col += vec3(0.85, 0.32, 0.08) * band * 1.15;

          // sun glow
          vec3 sd = normalize(uSunDir);
          float sunDot = max(dot(dir, sd), 0.0);
          float glow = pow(sunDot, 9.0) * 0.55 + pow(sunDot, 90.0) * 1.6;
          float sunUp = smoothstep(-0.09, 0.06, sd.y);
          col += uSunColor * glow * sunUp * (0.4 + 0.6 * uSunset);
          float disc = smoothstep(0.99965, 0.99985, sunDot);
          col += uSunDisc * disc * 14.0 * sunUp;

          // moon
          vec3 md = normalize(uMoonDir);
          float moonDot = max(dot(dir, md), 0.0);
          float moonUp = smoothstep(-0.05, 0.12, md.y);
          float moonDisc = smoothstep(0.99955, 0.99975, moonDot);
          col += vec3(0.78, 0.84, 1.0) * moonDisc * 2.6 * moonUp;
          col += vec3(0.30, 0.40, 0.65) * pow(moonDot, 40.0) * 0.35 * moonUp;

          // stars (two layers) + milky band
          float nightStars = uNight;
          if (dir.y > 0.0) {
            vec2 suv = vec2(atan(dir.z, dir.x) / 6.28318, asin(clamp(dir.y, -1.0, 1.0)) / 3.14159);
            suv.x += uTime * 0.0006;
            float s1 = stars(suv, 210.0, 0.86);
            float s2 = stars(suv * 1.7 + 11.0, 120.0, 0.93);
            float tw = 0.75 + 0.25 * sin(uTime * 2.0 + suv.x * 60.0);
            vec3 starCol = mix(vec3(0.75,0.82,1.0), vec3(1.0,0.92,0.8), hash(floor(suv*300.0)));
            col += starCol * (s1 * 1.5 + s2 * 2.2) * nightStars * tw;
            float milk = pow(fbm(suv * vec2(6.0, 3.0) + 3.0), 3.0) * smoothstep(0.0, 0.35, dir.y) * nightStars;
            col += vec3(0.10, 0.12, 0.18) * milk * 0.7;
          }

          // aurora borealis (northern sky, clear nights)
          float north = smoothstep(0.15, 0.9, -dir.z) * smoothstep(0.02, 0.25, dir.y) * smoothstep(0.72, 0.30, dir.y);
          float au = fbm(vec2(atan(dir.x, -dir.z) * 2.2 + uTime * 0.012, dir.y * 4.5 - uTime * 0.02));
          float aurora = smoothstep(0.58, 0.86, au) * north * uNight;
          col += vec3(0.05, 0.30, 0.16) * aurora * 0.85;

          // clouds
          if (dir.y > 0.008) {
            vec2 cuv = (dir.xz / (dir.y + 0.22)) * 0.55;
            cuv += vec2(uTime * 0.0035, uTime * 0.0012);
            float n = fbm(cuv * 1.25);
            float n2 = fbm(cuv * 3.7 + 5.0);
            float cover = uCloudCover;
            float c = smoothstep(cover, cover + 0.30, n * 0.75 + n2 * 0.35);
            float fade = smoothstep(0.0, 0.16, dir.y);
            float lit = clamp(dot(normalize(vec3(dir.x, 0.55, dir.z)), sd) * 0.5 + 0.5, 0.0, 1.0);
            vec3 cc = mix(uCloudDark, uCloudLit, lit * (0.55 + 0.45 * sunUp) + 0.12 * uNight);
            cc += uSunColor * pow(max(dot(dir, sd), 0.0), 4.0) * 0.18 * uSunset;
            col = mix(col, cc, c * 0.92 * fade);
          }

          // slight desaturation near the horizon
          col = mix(col, vec3(dot(col, vec3(0.33))), 0.10 * (1.0 - up));

          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.skyMat = mat;
    this.skyMesh = new THREE.Mesh(geo, mat);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -1000;
    this.skyMesh.name = 'sky';
    this.scene.add(this.skyMesh);
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xbfd4e8, 0x3a3626, 0.5);
    this.scene.add(hemi);
    this.hemi = hemi;

    const ambient = new THREE.AmbientLight(0x223044, 0.0);
    this.scene.add(ambient);
    this.ambient = ambient;

    const sun = new THREE.DirectionalLight(0xfff3de, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 320;
    sun.shadow.camera.left = -62;
    sun.shadow.camera.right = 62;
    sun.shadow.camera.top = 62;
    sun.shadow.camera.bottom = -62;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.45;
    sun.shadow.radius = 1.4;
    sun.shadow.blurSamples = 8;
    sun.target.position.set(0, 0, 0);
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    const moon = new THREE.DirectionalLight(0x9db6e0, 0.0);
    moon.castShadow = false;
    this.scene.add(moon);
    this.moonLight = moon;
  }

  setQuality(q) {
    const size = q === 'low' ? 1024 : q === 'high' ? 4096 : 2048;
    this.sunLight.shadow.mapSize.set(size, size);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  advance(dt) {
    this.hour += (dt / this.dayLength) * 24;
    while (this.hour >= 24) { this.hour -= 24; this.day += 1; this._onNewDay = true; }
    this.updateSun();
  }

  updateSun() {
    const overcast = this.overcast || 0;
    const A = ((this.hour - 12) / 24) * Math.PI * 2;
    const sunY = Math.cos(A) * 0.93;
    const sx = -Math.sin(A) * 0.92;
    const sz = -0.34;
    this.sunDir.set(sx, sunY, sz).normalize();

    const B = A + Math.PI * 0.92;
    this.moonDir.set(-Math.sin(B) * 0.86, Math.cos(B) * 0.80 + 0.10, 0.42).normalize();

    const sy = this.sunDir.y;
    const dayFactor = smoothstep(-0.10, 0.14, sy);
    const nightFactor = 1 - dayFactor;
    const sunset = Math.exp(-Math.pow(sy / 0.17, 2));

    const u = this.uniforms;
    u.uSunDir.value.copy(this.sunDir);
    u.uMoonDir.value.copy(this.moonDir);
    u.uNight.value = nightFactor;
    u.uSunset.value = sunset;

    const mix3 = (out, a, b, c, tn, ts) => {
      out.copy(a).lerp(b, ts).lerp(c, tn);
      return out;
    };
    // zenith / horizon: night -> day, warm tint near horizon
    mix3(u.uZenith.value, DAY.zenith, SUNSET.zenith, NIGHT.zenith, nightFactor, sunset * 0.55);
    mix3(u.uHorizon.value, DAY.horizon, SUNSET.horizon, NIGHT.horizon, nightFactor, sunset * 0.9);
    u.uCloudLit.value.copy(DAY.cloudLit).lerp(SUNSET.cloudLit, sunset * 0.85).lerp(NIGHT.cloudLit, nightFactor * 0.9)
      .multiplyScalar(1 - 0.3 * overcast);
    u.uCloudDark.value.copy(DAY.cloudDark).lerp(SUNSET.cloudDark, sunset * 0.6).lerp(NIGHT.cloudDark, nightFactor * 0.95)
      .multiplyScalar(1 - 0.22 * overcast);
    u.uCloudCover.value = 0.54 + 0.42 * overcast;

    const sunCol = new THREE.Color().copy(DAY.sun).lerp(SUNSET.sun, clamp(1 - sy / 0.4, 0, 1) * 0.9).lerp(NIGHT.sun, nightFactor);
    u.uSunColor.value.copy(sunCol);
    u.uSunDisc.value.copy(DAY.sun).lerp(SUNSET.sun, clamp(1 - sy / 0.35, 0, 1)).multiplyScalar(1.0);

    const fog = new THREE.Color().copy(DAY.fog).lerp(SUNSET.fog, sunset * 0.75).lerp(NIGHT.fog, nightFactor);
    this.sun.fogColor.copy(fog);
    this.sun.horizonColor.copy(u.uHorizon.value);
    this.sun.color.copy(sunCol);
    this.sun.intensity = smoothstep(-0.06, 0.22, sy) * 3.6 * (1 - 0.62 * overcast);
    this.sun.nightFactor = nightFactor;
    this.sun.dayFactor = dayFactor;
    this.sun.fogDensity = (lerp(0.0017, 0.0029, nightFactor) + sunset * 0.0004) * (1 + 1.4 * overcast) + 0.0006 * overcast;

    // lights
    this.sunLight.color.copy(sunCol);
    this.sunLight.intensity = this.sun.intensity;
    this.sunLight.visible = this.sunLight.intensity > 0.005;
    this.moonLight.intensity = nightFactor * smoothstep(-0.05, 0.25, this.moonDir.y) * 0.38;
    this.moonLight.position.copy(this.moonDir).multiplyScalar(100);

    this.hemi.color.copy(u.uHorizon.value).lerp(u.uZenith.value, 0.5).lerp(new THREE.Color(0x223344), nightFactor * 0.55);
    this.hemi.groundColor.set(0x2c2a1e).lerp(new THREE.Color(0x0a0d12), nightFactor * 0.85);
    this.hemi.intensity = lerp(0.75, 0.22, nightFactor) * (1 - 0.12 * overcast);
    this.ambient.color.set(0x91a8c8);
    this.ambient.intensity = nightFactor * 0.2;

    resultFog(this.scene, this.sun);
    this._nightFactor = nightFactor;
  }

  update(dt, camera, playerPos) {
    this.advance(dt);
    const u = this.uniforms;
    u.uTime.value += dt;
    this.skyMesh.position.copy(camera.position);
    this.skyMesh.quaternion.identity();

    // shadow camera follows the player
    const p = playerPos || camera.position;
    this.sunLight.position.set(p.x + this.sunDir.x * 130, p.y + Math.max(this.sunDir.y, 0.15) * 130, p.z + this.sunDir.z * 130);
    this.sunLight.target.position.set(p.x, p.y, p.z);
    this.sunLight.target.updateMatrixWorld();

    this._envTimer += dt;
    const moved = Math.abs(this.sunDir.y - this._lastEnvSunY) > 0.03;
    if (this._envTimer > 7 && (moved || this._envRT === null)) {
      this._envTimer = 0;
      this._lastEnvSunY = this.sunDir.y;
      this.updateEnvironment();
    }
  }

  updateEnvironment() {
    try {
      if (!this._pmrem) {
        if (!this.renderer) return;
        this._pmrem = new THREE.PMREMGenerator(this.renderer);
      }
      if (this._envRT) this._envRT.dispose();
      this._envRT = this._pmrem.fromScene(this._skyScene, 0.02, 1, 3000);
      this.scene.environment = this._envRT.texture;
      this.scene.environmentIntensity = 0.55;
    } catch (e) {
      console.warn('env map failed', e);
    }
  }

  get night() { return this._nightFactor ?? 0; }
  get nightFactor() { return this._nightFactor ?? 0; }
  get dayFactor() { return 1 - (this._nightFactor ?? 0); }
}

function resultFog(scene, sun) {
  if (!scene.fog) scene.fog = new THREE.FogExp2(sun.fogColor.getHex(), sun.fogDensity);
  scene.fog.color.copy(sun.fogColor);
  scene.fog.density = sun.fogDensity;
}
