import * as THREE from 'three';
import { fbm2, ridged2, smoothstep, clamp } from '../utils/noise.js';

export const WORLD_SIZE = 460;
const HALF = WORLD_SIZE / 2;
const SEG = 288;
export const WATER_Y = 1.0;

export function riverX(z) {
  return Math.sin(z * 0.011) * 27 + Math.sin(z * 0.027 + 1.7) * 11 + Math.sin(z * 0.062 + 0.3) * 3.5;
}

export class Terrain {
  constructor(seed = 1337) {
    this.seed = seed;
    this.size = WORLD_SIZE;
    this.half = HALF;
    this.seg = SEG;
    this.waterY = WATER_Y;
    this.step = WORLD_SIZE / SEG;
    this.heights = new Float32Array((SEG + 1) * (SEG + 1));
    this._generate();
  }

  baseHeight(x, z) {
    const s = this.seed;
    const hills = fbm2(x * 0.0135, z * 0.0135, { octaves: 5, seed: s });
    const detail = (fbm2(x * 0.055, z * 0.055, { octaves: 3, seed: s + 91 }) - 0.5) * 2.4;
    let h = 3.9 + hills * 10.5 + detail;

    // mountain ring at the borders (keeps the valley enclosed)
    const d = Math.max(Math.abs(x), Math.abs(z)) / HALF;
    const ring = smoothstep(0.52, 1.02, d);
    if (ring > 0) {
      const ridge = ridged2(x * 0.017, z * 0.017, { octaves: 4, seed: s + 7 });
      h += ring * (16 + ridge * 62) + ring * hills * 8;
    }
    return h;
  }

  carveRiver(h, x, z) {
    const rx = riverX(z);
    const dist = Math.abs(x - rx);
    // wide, gentle valley with a deep thread of water in the middle
    const width = 11 + 4.5 * Math.sin(z * 0.031 + 1.2) + 2 * Math.sin(z * 0.011);
    const channel = 1 - smoothstep(width * 0.35, width * 1.95, dist);
    h -= Math.pow(channel, 1.12) * 9.6;
    const flood = 1 - smoothstep(width * 1.7, width * 4.4, dist);
    h -= flood * 1.6;
    return h;
  }

  heightRaw(x, z) {
    let h = this.baseHeight(x, z);
    h = this.carveRiver(h, x, z);
    return h;
  }

  _generate() {
    const { seg, step } = this;
    for (let iz = 0; iz <= seg; iz++) {
      const z = iz * step - HALF;
      for (let ix = 0; ix <= seg; ix++) {
        const x = ix * step - HALF;
        this.heights[iz * (seg + 1) + ix] = this.heightRaw(x, z);
      }
    }
  }

  heightAt(x, z) {
    const gx = (x + HALF) / this.step;
    const gz = (z + HALF) / this.step;
    const ix = clamp(Math.floor(gx), 0, SEG - 1);
    const iz = clamp(Math.floor(gz), 0, SEG - 1);
    const fx = clamp(gx - ix, 0, 1), fz = clamp(gz - iz, 0, 1);
    const row = SEG + 1;
    const h00 = this.heights[iz * row + ix];
    const h10 = this.heights[iz * row + ix + 1];
    const h01 = this.heights[(iz + 1) * row + ix];
    const h11 = this.heights[(iz + 1) * row + ix + 1];
    return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz;
  }

  normalAt(x, z, target = new THREE.Vector3()) {
    const e = 1.2;
    const hL = this.heightAt(x - e, z), hR = this.heightAt(x + e, z);
    const hD = this.heightAt(x, z - e), hU = this.heightAt(x, z + e);
    return target.set(hL - hR, 2 * e, hD - hU).normalize();
  }

  slopeAt(x, z) {
    return 1 - this.normalAt(x, z).y;
  }

  isWater(x, z) {
    return this.heightAt(x, z) < this.waterY - 0.05;
  }

  nearRiver(x, z) {
    return Math.abs(x - riverX(z));
  }

  build(scene, textures, quality) {
    this._buildHeightTexture();
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = this.heightRaw(x, z);
      pos.setY(i, h);
      // macro tint variation: damp hollows, sun-baked rises
      const n = fbm2(x * 0.06, z * 0.06, { octaves: 4, seed: 311 });
      const nm = fbm2(x * 0.006, z * 0.006, { octaves: 3, seed: 88 });
      let t = 0.78 + n * 0.32 + (nm - 0.5) * 0.25;
      if (h < this.waterY + 2) t *= 0.88;
      colors[i * 3] = t * 0.96;
      colors[i * 3 + 1] = t;
      colors[i * 3 + 2] = t * 0.93;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.geometry = geo;

    const mat = new THREE.MeshStandardMaterial({
      map: textures.grass,
      normalMap: textures.grassNormal,
      vertexColors: true,
      roughness: 0.93,
      metalness: 0.0,
      dithering: true,
    });
    this.patchMaterial(mat, textures);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = quality !== 'low';
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.name = 'terrain';
    scene.add(mesh);
    this.mesh = mesh;

    // ---- water ----
    const waterGeo = new THREE.PlaneGeometry(WORLD_SIZE * 1.6, WORLD_SIZE * 1.6, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.2) },
      uSunColor: { value: new THREE.Color(1, 0.95, 0.85) },
      uSkyColor: { value: new THREE.Color(0.35, 0.55, 0.8) },
      uDeepColor: { value: new THREE.Color(0.028, 0.058, 0.052) },
      uFogColor: { value: new THREE.Color(0.6, 0.7, 0.8) },
      uFogDensity: { value: 0.0042 },
      uMoon: { value: 0 },
      uHeightMap: { value: this.heightTexture },
      uWorldSize: { value: WORLD_SIZE },
    };
    const waterMat = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      vertexShader: /* glsl */`
        varying vec3 vWPos;
        void main(){
          vec4 wp = modelMatrix * vec4(position,1.0);
          vWPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        precision highp float;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uDeepColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uMoon;
        uniform sampler2D uHeightMap;
        uniform float uWorldSize;
        varying vec3 vWPos;

        float hash(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
        float vnoise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          f = f*f*(3.0-2.0*f);
          float a = hash(i), b = hash(i+vec2(1.0,0.0)), c = hash(i+vec2(0.0,1.0)), d = hash(i+vec2(1.0,1.0));
          return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
        }

        vec2 waveGrad(vec2 p, vec2 dir, float freq, float speed, float amp){
          float ph = dot(p, dir) * freq + uTime * speed;
          return dir * (amp * freq * cos(ph));
        }

        void main(){
          vec2 p = vWPos.xz;
          // flowing current downstream (+z) + wind ripples
          vec2 flow = vec2(0.0, 0.55);
          vec2 g = vec2(0.0);
          g += waveGrad(p + flow * uTime, normalize(vec2( 1.0, 0.25)), 0.85, 1.9, 0.020);
          g += waveGrad(p + flow * uTime, normalize(vec2(-0.35, 1.0)), 1.70, 2.4, 0.013);
          g += waveGrad(p + flow * uTime, normalize(vec2( 0.9,-0.6)), 3.10, 3.1, 0.0075);
          g += waveGrad(p + flow * uTime, normalize(vec2(-0.8,-0.3)), 6.20, 3.9, 0.0042);

          // fine chop
          vec2 q = p * 1.6 + vec2(uTime * 0.45, uTime * 0.72);
          float n1 = vnoise(q), n2 = vnoise(q * 2.3 + 13.0);
          vec2 nGrad = vec2(vnoise(q + vec2(0.08,0.0)) - n1, vnoise(q + vec2(0.0,0.08)) - n1) * 0.9;
          g += nGrad * 0.9;

          vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
          vec3 V = normalize(cameraPosition - vWPos);
          float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
          fres = clamp(fres * 1.35, 0.0, 1.0);

          // river bed depth from the terrain height map
          vec2 huv = (vWPos.xz + uWorldSize * 0.5) / uWorldSize;
          float bed = texture2D(uHeightMap, huv).r * 96.0 - 16.0;
          float depth = clamp(1.0 - bed, 0.0, 12.0);
          float shallow = 1.0 - smoothstep(0.25, 2.2, depth);
          float shore = 1.0 - smoothstep(0.0, 0.55, depth);

          vec3 sunDir = normalize(uSunDir);
          vec3 R = reflect(-V, N);
          float spec = pow(max(dot(R, sunDir), 0.0), 320.0) * 5.0;
          float glint = pow(max(dot(R, sunDir), 0.0), 26.0) * 0.22;
          spec += glint * (0.5 + n2 * 0.5);

          // body colour: shallow water near banks looks clearer and warmer
          vec3 col = mix(uDeepColor, uDeepColor * 2.2 + vec3(0.03,0.05,0.03), n2 * 0.3);
          col = mix(col, vec3(0.10,0.14,0.10) + uSunColor * 0.05, shallow * 0.45);
          col = mix(col, uSkyColor, fres * 0.85);
          col += uSunColor * (spec + glint) * (1.0 + uMoon);
          // whitecap hints
          float caps = smoothstep(0.72, 0.95, n1) * smoothstep(0.55, 0.9, n2) * 0.16;
          col += vec3(caps) * (1.0 - fres) * (0.35 + uMoon * 0.6);
          // shoreline foam
          float foamN = vnoise(p * 2.1 + vec2(0.0, -uTime * 0.6)) * 0.6 + vnoise(p * 5.3 + 7.0) * 0.4;
          float foam = shore * smoothstep(0.35, 0.75, foamN) * (0.55 + uSunColor.g * 0.5);
          col = mix(col, vec3(0.72, 0.76, 0.74) * (0.35 + uSunColor * 0.6), foam * 0.65);

          float dist = length(cameraPosition - vWPos);
          float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = WATER_Y;
    water.receiveShadow = false;
    water.matrixAutoUpdate = false;
    water.updateMatrix();
    water.name = 'water';
    scene.add(water);
    this.water = water;

    // river bed darkening decal so shallow water reads with depth
    return mesh;
  }

  _buildHeightTexture() {
    const n = (SEG + 1) * (SEG + 1);
    const data = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const h = this.heights[i];
      data[i] = clamp(Math.round(((h + 16) / 96) * 255), 0, 255);
    }
    const tex = new THREE.DataTexture(data, SEG + 1, SEG + 1, THREE.RedFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.heightTexture = tex;
  }

  patchMaterial(mat, T) {
    const debugMode = new URLSearchParams(location.search).get('debug');
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassMap = { value: T.grass };
      shader.uniforms.uGrassN = { value: T.grassNormal };
      shader.uniforms.uDirtMap = { value: T.dirt };
      shader.uniforms.uDirtN = { value: T.dirtNormal };
      shader.uniforms.uRockMap = { value: T.rock };
      shader.uniforms.uRockN = { value: T.rockNormal };

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos;
          varying vec3 vWNorm;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vWNorm = normalize(mat3(modelMatrix) * objectNormal);`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos;
          varying vec3 vWNorm;
          uniform sampler2D uGrassMap; uniform sampler2D uGrassN;
          uniform sampler2D uDirtMap;  uniform sampler2D uDirtN;
          uniform sampler2D uRockMap;  uniform sampler2D uRockN;`)
        .replace('#include <map_fragment>', /* glsl */`
          vec3 wN = normalize(vWNorm);
          float slope = 1.0 - clamp(wN.y, 0.0, 1.0);
          vec2 wuv = vWPos.xz * 0.22;
          vec2 wuv2 = vWPos.xz * 0.79;
          float rockW = smoothstep(0.22, 0.55, slope);
          rockW = max(rockW, smoothstep(0.55, 0.9, slope));
          float mudW = 1.0 - smoothstep(1.0, 2.6, vWPos.y);
          float dirtW = max(smoothstep(0.05, 0.24, slope) * 0.85, mudW * 0.9) * (1.0 - rockW);
          float grassW = max(0.0, 1.0 - dirtW - rockW);
          vec3 gCol = texture2D(uGrassMap, wuv).rgb * 0.66 + texture2D(uGrassMap, wuv2).rgb * 0.34;
          vec3 dCol = texture2D(uDirtMap, wuv * 0.85).rgb * 0.68 + texture2D(uDirtMap, wuv2 * 0.7).rgb * 0.32;
          vec3 rCol = texture2D(uRockMap, wuv * 0.30 + wuv.yx * 0.11).rgb * 0.7 + texture2D(uRockMap, wuv2 * 0.55).rgb * 0.3;
          vec3 ground = gCol * grassW + dCol * dirtW + rCol * rockW;
          // snow on high ground
          float snow = smoothstep(34.0, 52.0, vWPos.y) * smoothstep(0.05, 0.45, wN.y);
          vec3 snowCol = mix(vec3(0.72,0.76,0.80), vec3(0.95,0.97,1.0), texture2D(uRockMap, wuv*0.5).g);
          ground = mix(ground, snowCol, snow * 0.92);
          diffuseColor.rgb *= ground;
          ${debugMode === 'terrain' ? 'diffuseColor.rgb = vec3(1.0, 0.0, 0.0);' : ''}
          ${debugMode === 'uv' ? 'diffuseColor.rgb = vec3(fract(vWPos.x*0.5), fract(vWPos.z*0.5), 0.3);' : ''}
          ${debugMode === 'tex' ? 'diffuseColor.rgb = texture2D(uGrassMap, vWPos.xz*0.16).rgb;' : ''}
        `)
        .replace('#include <normal_fragment_maps>', /* glsl */`
          vec3 nG = (texture2D(uGrassN, wuv).xyz * 0.6 + texture2D(uGrassN, wuv2).xyz * 0.4) * 2.0 - 1.0;
          vec3 nD = (texture2D(uDirtN, wuv * 0.85).xyz * 0.65 + texture2D(uDirtN, wuv2 * 0.7).xyz * 0.35) * 2.0 - 1.0;
          vec3 nR = (texture2D(uRockN, wuv * 0.30 + wuv.yx * 0.11).xyz * 0.7 + texture2D(uRockN, wuv2 * 0.55).xyz * 0.3) * 2.0 - 1.0;
          vec3 nMap = normalize(nG * grassW + nD * dirtW + nR * rockW);
          vec3 Tw = normalize(vec3(wN.z, 0.0, -wN.x) + vec3(0.0001, 0.0, 0.0));
          vec3 Bw = cross(wN, Tw);
          float nScale = mix(0.35, 1.0, 1.0 - grassW * 0.55);
          vec3 Pw = Tw * (nMap.x * nScale) + Bw * (nMap.y * nScale) + wN * max(nMap.z, 0.05);
          normal = normalize((viewMatrix * vec4(Pw, 0.0)).xyz);
        `);
    };
    mat.customProgramCacheKey = () => 'terrain-splat-v2';
    mat.userData.isSplat = true;
  }

  updateWater(time, sun) {
    const u = this.waterUniforms;
    if (!u) return;
    u.uTime.value = time;
    u.uSunDir.value.copy(sun.dir);
    u.uSunColor.value.copy(sun.color);
    u.uSkyColor.value.copy(sun.horizonColor);
    u.uFogColor.value.copy(sun.fogColor);
    u.uFogDensity.value = sun.fogDensity;
    u.uMoon.value = sun.nightFactor;
  }
}
