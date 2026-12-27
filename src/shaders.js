// ---------------------------------------------------------------------------
//  Сложная геометрия · all geometry lives in one fragment shader
//  Неявные поверхности и фракталы, рейтрейсинг по distance-полям.
// ---------------------------------------------------------------------------

export const VERT_SRC = `#version 300 es
in vec2 aPos;
void main(){
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const FRAG_SRC = `#version 300 es
precision highp float;
precision highp int;

out vec4 outColor;

uniform vec2  uRes;
uniform float uTime;
uniform vec3  uEye;
uniform mat3  uCam;
uniform int   uScene;
uniform float uFade;
uniform float uExposure;
uniform vec2  uOffset;

const float PI    = 3.141592653589793;
const float FOCAL = 2.35;
const float FAR   = 40.0;

// --------------------------------------------------------------- утилиты ---

float hash12(vec2 p){
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float sdBox(vec3 p, vec3 b){
  vec3 q = abs(p) - b;
  return length(max(q, vec3(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0);
}

float sdRoundBox(vec3 p, vec3 b, float r){
  return sdBox(p, b - vec3(r)) - r;
}

vec3 iridescence(float t){
  return 0.55 + 0.45 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67)));
}

// ------------------------------------------------------------- 01 гироид ---
//  f = sin x cos y + sin y cos z + sin z cos x
//  трижды периодическая минимальная поверхность; DE = |f| / |grad f|

float deGyroid(vec3 p){
  const float k = 4.2;
  vec3 q = p * k;
  float sx = sin(q.x), cx = cos(q.x);
  float sy = sin(q.y), cy = cos(q.y);
  float sz = sin(q.z), cz = cos(q.z);
  float f = sx * cy + sy * cz + sz * cx;
  vec3  g = k * vec3(cx * cy - sz * sx,
                     cy * cz - sx * sy,
                     cz * cx - sy * sz);
  return abs(f) / max(length(g), 1e-4);
}

// ------------------------------------------------------ 02 алмаз Шварца ---
//  f = sin x sin y sin z + sin x cos y cos z + cos x sin y cos z + cos x cos y sin z

float deDiamond(vec3 p){
  const float k = 3.6;
  vec3 q = p * k;
  float sx = sin(q.x), cx = cos(q.x);
  float sy = sin(q.y), cy = cos(q.y);
  float sz = sin(q.z), cz = cos(q.z);
  float f = sx*sy*sz + sx*cy*cz + cx*sy*cz + cx*cy*sz;
  vec3  g = k * vec3(cx*sy*sz + cx*cy*cz - sx*sy*cz - sx*cy*sz,
                     sx*cy*sz - sx*sy*cz + cx*cy*cz - cx*sy*sz,
                     sx*sy*cz - sx*cy*sz - cx*sy*cz + cx*cy*sz);
  return abs(f) / max(length(g), 1e-4);
}

// ---------------------------------------------------- 03 бутылка Клейна ---
//  (x²+y²+z²+2y−1)((x²+y²+z²−2y−1)²−8z²) + 16xz(x²+y²+z²−2y−1) = 0

float deKlein(vec3 p){
  const float k = 2.0;
  vec3 u = p * k;
  float x = u.x, y = u.y, z = u.z;
  float r2 = x*x + y*y + z*z;
  float A = r2 + 2.0*y - 1.0;
  float B = r2 - 2.0*y - 1.0;
  float f = A * (B*B - 8.0*z*z) + 16.0*x*z*B;

  float Au = 2.0*x, Av = 2.0*y + 2.0, Aw = 2.0*z;
  float Bu = 2.0*x, Bv = 2.0*y - 2.0, Bw = 2.0*z;

  float gu = Au*(B*B - 8.0*z*z) + A*2.0*B*Bu + 16.0*z*B + 16.0*x*z*Bu;
  float gv = Av*(B*B - 8.0*z*z) + A*2.0*B*Bv + 16.0*x*z*Bv;
  float gw = Aw*(B*B - 8.0*z*z) + A*(2.0*B*Bw - 16.0*z) + 16.0*x*B + 16.0*x*z*Bw;

  vec3 g = k * vec3(gu, gv, gw);
  return abs(f) / max(length(g), 1e-4);
}

// ----------------------------------------------------- 04 губка Менгера ---
//  каждую итерацию куб заменяется 20 меньшими: 20^4 = 160 000 тел

float sdMenger(vec3 p){
  float d = sdBox(p, vec3(1.0));
  float s = 1.0;
  for(int i = 0; i < 4; i++){
    vec3 a = mod(p * s, 2.0) - 1.0;
    s *= 3.0;
    vec3 r = abs(1.0 - 3.0 * abs(a));
    float da = max(r.x, r.y);
    float db = max(r.y, r.z);
    float dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.0) / s;
    d = max(d, c);
  }
  return d;
}

// ------------------------------------------------------- 05 мандельбульб ---
//  z ← z⁸ + c внутри октав

float sdBulb(vec3 p){
  vec3 z = p;
  float dr = 1.0;
  float r = length(z);
  for(int i = 0; i < 7; i++){
    r = length(z);
    if(r > 2.0) break;
    float theta = acos(clamp(z.z / max(r, 1e-6), -1.0, 1.0));
    float phi   = atan(z.y, z.x);
    dr = pow(r, 7.0) * 8.0 * dr + 1.0;
    float zr = pow(r, 8.0);
    theta *= 8.0;
    phi   *= 8.0;
    z = zr * vec3(sin(theta) * cos(phi), sin(theta) * sin(phi), cos(theta)) + p;
  }
  return max(0.5 * log(max(r, 1e-6)) * r / dr, 0.0006);
}

// ------------------------------------------------------------- сцена ---

float mapScene(vec3 p){
  if(uScene == 0){
    return max(deGyroid(p), sdRoundBox(p, vec3(1.5), 0.05));
  } else if(uScene == 1){
    return max(deDiamond(p), sdRoundBox(p, vec3(1.5), 0.05));
  } else if(uScene == 2){
    return max(deKlein(p), length(p) - 1.85);
  } else if(uScene == 3){
    return sdMenger(p * (1.0 / 1.5)) * 1.5;
  }
  return sdBulb(p * 1.15) / 1.15;
}

vec3 calcNormal(vec3 p){
  const vec2 k = vec2(1.0, -1.0);
  const float h = 0.0016;
  return normalize(k.xyy * mapScene(p + k.xyy * h) +
                   k.yyx * mapScene(p + k.yyx * h) +
                   k.yxy * mapScene(p + k.yxy * h) +
                   k.xxx * mapScene(p + k.xxx * h));
}

float softShadow(vec3 ro, vec3 rd, float k){
  float res = 1.0;
  float t = 0.015;
  for(int i = 0; i < 42; i++){
    float h = mapScene(ro + rd * t);
    res = min(res, k * h / t);
    if(res < 0.015) break;
    t += clamp(h * 0.9, 0.02, 0.55);
    if(t > 7.0) break;
  }
  return clamp(res, 0.0, 1.0);
}

float calcAO(vec3 p, vec3 n){
  float occ = 0.0;
  float sca = 1.0;
  for(int i = 0; i < 5; i++){
    float h = 0.01 + 0.11 * float(i) / 4.0;
    float d = mapScene(p + n * h);
    occ += (h - d) * sca;
    sca *= 0.82;
  }
  return clamp(1.0 - 2.4 * occ, 0.0, 1.0);
}

float march(vec3 ro, vec3 rd, out vec3 hp){
  float t = 0.0;
  for(int i = 0; i < 170; i++){
    vec3 p = ro + rd * t;
    float d = mapScene(p);
    if(d < 0.0006 + 0.0006 * t){
      hp = p;
      return t;
    }
    t += max(d * 0.8, 0.0012);
    if(t > FAR) break;
  }
  hp = ro + rd * t;
  return -1.0;
}

// ------------------------------------------------------------ палитры ---

void scenePalette(out vec3 c1, out vec3 c2){
  if(uScene == 0){      c1 = vec3(1.00, 0.86, 0.62); c2 = vec3(0.42, 0.22, 0.09); }
  else if(uScene == 1){ c1 = vec3(0.70, 0.87, 1.00); c2 = vec3(0.14, 0.24, 0.46); }
  else if(uScene == 2){ c1 = vec3(1.00, 0.58, 0.42); c2 = vec3(0.40, 0.09, 0.26); }
  else if(uScene == 3){ c1 = vec3(0.76, 0.90, 0.86); c2 = vec3(0.13, 0.27, 0.29); }
  else {                c1 = vec3(1.00, 0.76, 0.42); c2 = vec3(0.34, 0.11, 0.50); }
}

vec3 sceneAccent(){
  if(uScene == 0) return vec3(1.00, 0.62, 0.18);
  if(uScene == 1) return vec3(0.28, 0.62, 1.00);
  if(uScene == 2) return vec3(1.00, 0.26, 0.52);
  if(uScene == 3) return vec3(0.18, 0.95, 0.72);
  return vec3(0.72, 0.34, 1.00);
}

vec3 background(vec3 rd){
  float h = clamp(rd.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = mix(vec3(0.004, 0.006, 0.014), vec3(0.020, 0.026, 0.048), h);
  c += sceneAccent() * 0.05 * pow(clamp(1.0 - length(rd.xy), 0.0, 1.0), 3.0);
  return c;
}

// --------------------------------------------------------------- свет ---

vec3 render(vec3 ro, vec3 rd){
  vec3 hp;
  float t = march(ro, rd, hp);
  if(t < 0.0) return background(rd);

  vec3 n = calcNormal(hp);
  vec3 v = -rd;

  vec3 c1, c2;
  scenePalette(c1, c2);
  vec3 accent = sceneAccent();

  float band = 0.5 + 0.5 * sin(hp.y * 5.0 + hp.x * 2.6 + hp.z * 1.3 + uTime * 0.25);
  vec3 alb = mix(c2, c1, band);

  vec3 L1 = normalize(vec3(0.75, 0.88, 0.55));
  vec3 L2 = normalize(vec3(-0.85, 0.15, -0.45));

  float dif = clamp(dot(n, L1), 0.0, 1.0);
  float sha = softShadow(hp + n * 0.012, L1, 9.0);
  float ao  = calcAO(hp, n);
  float con = clamp(dot(n, L2), 0.0, 1.0);
  float fre = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 3.5);
  float spe = pow(clamp(dot(reflect(rd, n), L1), 0.0, 1.0), 48.0);

  vec3 col = vec3(0.0);
  col += alb * dif * sha * vec3(1.00, 0.93, 0.82) * 1.35;
  col += alb * ao * 0.11 * mix(vec3(0.25, 0.30, 0.45), accent, 0.55);
  col += alb * con * ao * 0.62 * accent;
  col += spe * sha * vec3(1.0, 0.96, 0.9) * 1.1;
  col += iridescence(0.25 + fre * 1.6 + 0.03 * uTime) * fre * 0.45;
  col += accent * pow(fre, 1.6) * 0.38;

  // мягкий светящийся ореол вокруг силуэта
  float fres = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 6.0);
  col += accent * fres * 0.6;

  return col;
}

// ---------------------------------------------------------------- main ---

void main(){
  vec2 uv = (2.0 * gl_FragCoord.xy - uRes) / uRes.y + uOffset;
  vec3 rd = normalize(uCam * vec3(uv, FOCAL));
  vec3 col = render(uEye, rd);

  float vig = smoothstep(1.85, 0.35, length(uv * vec2(0.75, 1.0)));
  col *= 0.45 + 0.55 * vig;

  col *= uFade;
  col = vec3(1.0) - exp(-col * uExposure);
  col = pow(col, vec3(1.0 / 2.2));
  col += (hash12(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) / 255.0;

  outColor = vec4(col, 1.0);
}
`;
