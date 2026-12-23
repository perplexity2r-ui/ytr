import * as THREE from './three.module.min.js';
/* ================= Dark Side Moon — 3D рендерер (Three.js) =================
   Логика игры (game.js) работает в плоскости (x,y), здесь она отображается
   в 3D: логическое (x,y) -> мировое (x, высота, y). Мышь превращается в луч
   из камеры на плоскость земли — прицел и строительство работают из любого
   положения камеры. */
(function(){
const API = window.__DSM3D_API;
if(!API){ console.warn('[DSM3D] API не найден'); return; }
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const D2R=Math.PI/180;

/* ---------- WebGL ---------- */
let renderer;
try{ renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'}); }
catch(e){ console.warn('[DSM3D] WebGL недоступен:',e); return; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.07;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const cv3=renderer.domElement; cv3.id='threeCanvas';
document.body.insertBefore(cv3,document.body.firstChild);

const scene=new THREE.Scene();
scene.background=new THREE.Color(0x16263f);
scene.fog=new THREE.Fog(0x8296ad,1150,3900);
const camera=new THREE.PerspectiveCamera(58,innerWidth/innerHeight,1,12000);
const raycaster=new THREE.Raycaster();
const groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0);

const hemi=new THREE.HemisphereLight(0xbcd6ff,0x4a443c,0.55); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff0d4,2.2);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-680; sun.shadow.camera.right=680;
sun.shadow.camera.top=680; sun.shadow.camera.bottom=-680;
sun.shadow.camera.near=1; sun.shadow.camera.far=3200;
sun.shadow.bias=-0.0006;
scene.add(sun); scene.add(sun.target);
const amb=new THREE.AmbientLight(0x8899bb,0.14); scene.add(amb);

const ov=document.getElementById('game');
const octx=ov.getContext('2d');

window.addEventListener('resize',()=>{
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
});

/* ---------- Текстуры (canvas) ---------- */
function canvasTex(w,h,draw){
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace;
  t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  return t;
}
const glowTex=canvasTex(128,128,(g)=>{
  const gr=g.createRadialGradient(64,64,2,64,64,64);
  gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.35,'rgba(255,255,255,0.5)'); gr.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gr; g.fillRect(0,0,128,128);
});
const iconTexCache=new Map();
function iconTex(emoji){
  if(iconTexCache.has(emoji))return iconTexCache.get(emoji);
  const t=canvasTex(128,128,(g)=>{ g.font='90px sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(emoji,64,70); });
  iconTexCache.set(emoji,t); return t;
}
const labelTexCache=new Map();
function labelTex(text,color){
  const key=text+'|'+(color||'#fff');
  if(labelTexCache.has(key))return labelTexCache.get(key);
  const meas=document.createElement('canvas').getContext('2d');
  meas.font='bold 30px sans-serif';
  const tw=Math.ceil(meas.measureText(text).width)+28;
  const t=canvasTex(tw,52,(g)=>{
    g.fillStyle='rgba(6,11,22,0.74)';
    g.beginPath();
    g.moveTo(14,4); g.lineTo(tw-14,4); g.arcTo(tw-2,4,tw-2,16,10); g.lineTo(tw-2,36);
    g.arcTo(tw-2,48,tw-14,48,10); g.lineTo(14,48); g.arcTo(2,48,2,36,10);
    g.lineTo(2,16); g.arcTo(2,4,14,4,10); g.closePath(); g.fill();
    g.strokeStyle='rgba(140,190,255,0.55)'; g.lineWidth=2; g.stroke();
    g.font='bold 30px sans-serif'; g.textAlign='center'; g.textBaseline='middle';
    g.fillStyle=color||'#eaf2ff'; g.fillText(text,tw/2,28);
  });
  labelTexCache.set(key,t); return t;
}
function makeLabel(text,height,color){
  const tex=labelTex(text,color);
  const m=new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false});
  const s=new THREE.Sprite(m);
  s.scale.set(height*tex.image.width/tex.image.height,height,1);
  return s;
}
function makeGlow(scale,color,opacity,sharedMat){
  const m=sharedMat||new THREE.SpriteMaterial({map:glowTex,color:color||0xffffff,transparent:true,opacity:opacity===undefined?0.6:opacity,depthWrite:false,blending:THREE.AdditiveBlending});
  const s=new THREE.Sprite(m); s.scale.set(scale,scale,1); return s;
}
const lampGlowMat=new THREE.SpriteMaterial({map:glowTex,color:0xffd98a,transparent:true,opacity:0.5,depthWrite:false,blending:THREE.AdditiveBlending});

/* ---------- Материалы / геометрия (кеш) ---------- */
const matCache=new Map();
function mat(color,o){
  o=o||{};
  const key=color+'|'+(o.emissive||0)+'|'+(o.ei||1)+'|'+(o.transparent?1:0)+'|'+(o.opacity===undefined?1:o.opacity)+'|'+(o.side||0);
  if(matCache.has(key))return matCache.get(key);
  const m=new THREE.MeshLambertMaterial({
    color:color,
    emissive:o.emissive||0x000000,
    emissiveIntensity:o.ei===undefined?1:o.ei,
    transparent:!!o.transparent,
    opacity:o.opacity===undefined?1:o.opacity,
    side:o.side||THREE.FrontSide,
  });
  matCache.set(key,m); return m;
}
function dynMat(color,emissive,ei){
  return new THREE.MeshLambertMaterial({color,emissive:emissive||0x000000,emissiveIntensity:ei===undefined?1:ei});
}
function basicMat(color,opacity,opts){
  opts=opts||{};
  return new THREE.MeshBasicMaterial({color,transparent:opacity!==undefined&&opacity<1,opacity:opacity===undefined?1:opacity,
    side:opts.double?THREE.DoubleSide:THREE.FrontSide,depthWrite:opts.depthWrite!==false,wireframe:!!opts.wire,blending:opts.add?THREE.AdditiveBlending:THREE.NormalBlending});
}
const geoCache=new Map();
function GBOX(w,h,d){const k='b'+w+','+h+','+d;if(!geoCache.has(k))geoCache.set(k,new THREE.BoxGeometry(w,h,d));return geoCache.get(k);}
function GCYL(rt,rb,h,s){s=s||12;const k='c'+rt+','+rb+','+h+','+s;if(!geoCache.has(k))geoCache.set(k,new THREE.CylinderGeometry(rt,rb,h,s));return geoCache.get(k);}
function GCONE(r,h,s){s=s||8;const k='k'+r+','+h+','+s;if(!geoCache.has(k))geoCache.set(k,new THREE.ConeGeometry(r,h,s));return geoCache.get(k);}
function GSPH(r){const k='s'+r;if(!geoCache.has(k))geoCache.set(k,new THREE.SphereGeometry(r,14,10));return geoCache.get(k);}
function GOCT(r){const k='o'+r;if(!geoCache.has(k))geoCache.set(k,new THREE.OctahedronGeometry(r));return geoCache.get(k);}
function addMesh(parent,geo,material,x,y,z){
  const m=new THREE.Mesh(geo,material); m.position.set(x,y,z);
  m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
}
function addBox(parent,w,h,d,x,y,z,color,o){return addMesh(parent,GBOX(w,h,d),o&&o.mat?o.mat:mat(color,o),x,y,z);}
function addCyl(parent,rt,rb,h,x,y,z,color,o,seg){return addMesh(parent,GCYL(rt,rb,h,seg),o&&o.mat?o.mat:mat(color,o),x,y,z);}
function addCone(parent,r,h,x,y,z,color,o,seg){return addMesh(parent,GCONE(r,h,seg||8),o&&o.mat?o.mat:mat(color,o),x,y,z);}
function addSph(parent,r,x,y,z,color,o){return addMesh(parent,GSPH(r),o&&o.mat?o.mat:mat(color,o),x,y,z);}
function addSprite(parent,tex,x,y,z,scale,color,opacity){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:color||0xffffff,transparent:true,opacity:opacity===undefined?1:opacity,depthWrite:false}));
  s.position.set(x,y,z); s.scale.set(scale,scale,1); parent.add(s); return s;
}
/* Полоса здоровья (билборд) */
const barList=[];
function makeBar(width,height,fgColor){
  const g=new THREE.Group();
  const bg=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({color:0x0a0f18,transparent:true,opacity:0.72,depthTest:false}));
  const fgGeo=new THREE.PlaneGeometry(1,1); fgGeo.translate(0.5,0,0);
  const fg=new THREE.Mesh(fgGeo,new THREE.MeshBasicMaterial({color:fgColor,depthTest:false,transparent:true,opacity:0.95}));
  fg.position.set(-width/2+1,0,0.02); fg.scale.set(width-2,height*0.68,1);
  bg.renderOrder=998; fg.renderOrder=999;
  g.add(bg); g.add(fg); g.userData.fg=fg; g.userData.w=width;
  barList.push(g);
  return g;
}
function setBar(g,frac,color){
  if(!g)return;
  g.userData.fg.scale.x=Math.max(0,(g.userData.w-2)*clamp(frac,0,1));
  if(color)g.userData.fg.material.color.setHex(color);
}

/* ---------- Земля, вода, небо ---------- */
const WORLD_W=API.WORLD.w, WORLD_H=API.WORLD.h;
let waterTex=null;
function buildGround(){
  const tex=canvasTex(1024,768,(g,w,h)=>{
    const sx=w/WORLD_W, sy=h/WORLD_H;
    g.fillStyle='#7e828b'; g.fillRect(0,0,w,h);
    for(const z of API.ZONES){
      g.globalAlpha=z.id==='sea'?1:0.85; g.fillStyle=z.color;
      g.beginPath(); g.ellipse(z.cx*sx,z.cy*sy,z.rx*sx,z.ry*sy,0,0,7); g.fill();
    }
    g.globalAlpha=1;
    // шум реголита
    for(let i=0;i<7000;i++){
      const v=Math.random();
      g.fillStyle=v<0.5?'rgba(50,54,62,0.16)':'rgba(200,205,215,0.13)';
      g.fillRect(Math.random()*w,Math.random()*h,2,2);
    }
    // кратеры
    for(let i=0;i<150;i++){
      const x=Math.random()*w,y=Math.random()*h,r=4+Math.random()*20;
      g.fillStyle='rgba(55,58,66,0.35)'; g.beginPath(); g.ellipse(x,y,r,r*0.6,0,0,7); g.fill();
      g.fillStyle='rgba(185,190,200,0.28)'; g.beginPath(); g.ellipse(x-2,y-2,r*0.7,r*0.4,0,0,7); g.fill();
    }
    // ледяные трещины
    const ice=API.ZONES[1];
    g.strokeStyle='rgba(255,255,255,0.55)'; g.lineWidth=1.2;
    for(let i=0;i<26;i++){
      const x=(ice.cx-480+Math.random()*960)*sx, y=(ice.cy-380+Math.random()*760)*sy;
      g.beginPath(); g.moveTo(x,y); g.lineTo(x+18-Math.random()*36,y+12-Math.random()*24); g.lineTo(x+36-Math.random()*60,y+8-Math.random()*20); g.stroke();
    }
    // кратер: радиоактивное свечение
    const cr=API.ZONES[0];
    const rg=g.createRadialGradient(cr.cx*sx,cr.cy*sy,5,cr.cx*sx,cr.cy*sy,150);
    rg.addColorStop(0,'rgba(140,255,90,0.45)'); rg.addColorStop(1,'rgba(140,255,90,0)');
    g.fillStyle=rg; g.beginPath(); g.arc(cr.cx*sx,cr.cy*sy,150,0,7); g.fill();
    // посадочная площадка у модуля
    g.fillStyle='rgba(45,49,58,0.8)'; g.fillRect(560*sx,1390*sy,240*sx,190*sy);
    g.strokeStyle='rgba(255,179,71,0.8)'; g.lineWidth=2; g.strokeRect(560*sx,1390*sy,240*sx,190*sy);
  });
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(WORLD_W,WORLD_H),new THREE.MeshLambertMaterial({map:tex}));
  ground.rotation.x=-Math.PI/2; ground.position.set(WORLD_W/2,0,WORLD_H/2);
  ground.receiveShadow=true; scene.add(ground);
  const outer=new THREE.Mesh(new THREE.CircleGeometry(7000,40),mat(0x565b63));
  outer.rotation.x=-Math.PI/2; outer.position.set(WORLD_W/2,-3,WORLD_H/2); outer.receiveShadow=true; scene.add(outer);
  // вода
  waterTex=canvasTex(256,256,(g)=>{
    g.fillStyle='#14598c'; g.fillRect(0,0,256,256);
    g.strokeStyle='rgba(170,225,255,0.5)'; g.lineWidth=2;
    for(let i=0;i<40;i++){
      const y=Math.random()*256,x=Math.random()*256;
      g.beginPath(); g.arc(x,y,8+Math.random()*14,Math.PI*1.1,Math.PI*1.9); g.stroke();
    }
  });
  waterTex.wrapS=waterTex.wrapT=THREE.RepeatWrapping; waterTex.repeat.set(9,7);
  const sea=API.ZONES[2];
  const shore=new THREE.Mesh(new THREE.RingGeometry(0.9,1.09,56),mat(0xc9b183));
  shore.rotation.x=-Math.PI/2; shore.position.set(sea.cx,2,sea.cy); shore.scale.set(sea.rx*0.86,sea.ry*0.84,1); shore.receiveShadow=true; scene.add(shore);
  const water=new THREE.Mesh(new THREE.CircleGeometry(1,56),new THREE.MeshPhongMaterial({color:0x2a7fc0,map:waterTex,transparent:true,opacity:0.84,shininess:140,specular:0xaaddff}));
  water.rotation.x=-Math.PI/2; water.position.set(sea.cx,3.5,sea.cy); water.scale.set(sea.rx*0.86,sea.ry*0.84,1); scene.add(water);
}

/* ---------- Небо: звёзды и Земля ---------- */
let starsMat=null, earthMesh=null;
function buildSky(){
  const n=1000,pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    const a=Math.random()*Math.PI*2, e=Math.random()*Math.PI*0.55+0.06, r=4200;
    pos[i*3]=Math.cos(a)*Math.cos(e)*r; pos[i*3+1]=Math.sin(e)*r; pos[i*3+2]=Math.sin(a)*Math.cos(e)*r;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  starsMat=new THREE.PointsMaterial({color:0xcfe2ff,size:1.7,sizeAttenuation:false,transparent:true,opacity:0.5,fog:false,depthWrite:false});
  const stars=new THREE.Points(geo,starsMat); stars.name='skyStars'; scene.add(stars); scene.userData.stars=stars;
  const etex=canvasTex(512,256,(g,w,h)=>{
    const gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,'#3a7bd5'); gr.addColorStop(0.55,'#2b5fb3'); gr.addColorStop(1,'#4a90d9');
    g.fillStyle=gr; g.fillRect(0,0,w,h);
    g.fillStyle='#57a86b';
    const blob=(x,y,r)=>{g.beginPath();g.ellipse(x,y,r*1.6,r,0.5,0,7);g.fill();};
    blob(120,80,42); blob(160,150,30); blob(300,70,52); blob(340,140,36); blob(430,100,28); blob(70,170,24);
    g.fillStyle='rgba(255,255,255,0.75)';
    for(let i=0;i<26;i++){g.beginPath();g.ellipse(Math.random()*w,Math.random()*h,14+Math.random()*30,4+Math.random()*6,0,0,7);g.fill();}
    g.fillStyle='rgba(255,255,255,0.9)'; g.fillRect(0,0,w,14); g.fillRect(0,h-14,w,14);
  });
  earthMesh=new THREE.Mesh(new THREE.SphereGeometry(230,28,20),new THREE.MeshLambertMaterial({map:etex,emissive:0x112244,emissiveIntensity:0.35,fog:false}));
  earthMesh.position.set(-1500,1650,-2900); scene.add(earthMesh);
  const eg=makeGlowMaterial(900,0x6fa8ff,0.28); const es=new THREE.Sprite(eg);
  es.position.copy(earthMesh.position); es.scale.set(980,980,1); scene.add(es);
}
function makeGlowMaterial(scale,color,opacity){
  return new THREE.SpriteMaterial({map:glowTex,color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,fog:false});
}

/* ---------- Декорации (инстансинг) ---------- */
const treeCanopyMat=()=>mat(0x2b8aa8,{emissive:0x165a76,ei:0.5});
function buildDecor(decor){
  if(!decor)return;
  const byKind={}; for(const d of decor)(byKind[d.kind]=byKind[d.kind]||[]).push(d);
  const dummy=new THREE.Object3D();
  function inst(geo,material,list,place,yBase){
    if(!list||!list.length)return;
    const im=new THREE.InstancedMesh(geo,material,list.length);
    list.forEach((d,i)=>{ place(dummy,d); dummy.updateMatrix(); im.setMatrixAt(i,dummy.matrix); });
    im.castShadow=true; im.receiveShadow=true; scene.add(im); return im;
  }
  inst(new THREE.DodecahedronGeometry(15,0),mat(0x767c88),byKind.rock,(o,d)=>{o.position.set(d.x,7*d.s,d.y);o.rotation.set(d.rot,d.rot*2,d.rot);o.scale.setScalar(d.s);});
  // кристаллические деревья
  inst(new THREE.CylinderGeometry(3,5.5,17,7),mat(0x4a3a28),byKind.tree,(o,d)=>{o.position.set(d.x,8*d.s,d.y);o.rotation.set(0,d.rot,0);o.scale.setScalar(d.s);});
  inst(new THREE.ConeGeometry(21,54,6),treeCanopyMat(),byKind.tree,(o,d)=>{o.position.set(d.x,42*d.s,d.y);o.rotation.set(0,d.rot,0);o.scale.set(d.s,d.s*1.05,d.s);});
  inst(new THREE.ConeGeometry(11,34,5),mat(0xcfeaf8,{emissive:0x2a4a5a,ei:0.4}),byKind.shard,(o,d)=>{o.position.set(d.x,15*d.s,d.y);o.rotation.set(0.12,d.rot,0.06);o.scale.setScalar(d.s);});
  inst(new THREE.CylinderGeometry(30,37,7,12),mat(0xc9b183),byKind.island,(o,d)=>{o.position.set(d.x,2,d.y);o.rotation.set(0,d.rot,0);o.scale.set(d.s,1,d.s);});
  const radGeo=new THREE.CircleGeometry(25,18); radGeo.rotateX(-Math.PI/2);
  const im=inst(radGeo,mat(0x7fe84d,{emissive:0x3a8c1d,ei:0.9}),byKind.radpool,(o,d)=>{o.position.set(d.x,4,d.y);o.rotation.set(0,d.rot,0);o.scale.set(d.s,1,d.s*0.7);});
  if(im){im.castShadow=false;}
  // обломки кораблей
  for(const d of (byKind.wreck||[])){
    const g=new THREE.Group(); g.position.set(d.x,8,d.y); g.rotation.y=d.rot; g.scale.setScalar(d.s);
    addBox(g,68,20,24,0,6,0,0x7a6753);
    addBox(g,52,14,18,-4,20,0,0x8f7d68);
    addBox(g,24,8,34,18,5,0,0x64503e);
    scene.add(g);
  }
}

/* ---------- Залежи ресурсов ---------- */
const crystalGlowMat=mat(0x57c7ff,{emissive:0x2a9fd8,ei:0.9});
const thermalGlowMat=mat(0xff9c42,{emissive:0xd85a1d,ei:1.1});
const glowSpriteMats=new Map();
function glowSpriteMat(color,op){
  const k=color+'|'+op;
  if(!glowSpriteMats.has(k))glowSpriteMats.set(k,new THREE.SpriteMaterial({map:glowTex,color,transparent:true,opacity:op,depthWrite:false,blending:THREE.AdditiveBlending}));
  return glowSpriteMats.get(k);
}
function addGlow(parent,scale,color,op,x,y,z){
  const s=new THREE.Sprite(glowSpriteMat(color,op)); s.position.set(x,y,z); s.scale.set(scale,scale,1); parent.add(s); return s;
}
const nodeRockGeo=new THREE.DodecahedronGeometry(16,0);
function buildNodeMesh(n){
  const g=new THREE.Group();
  switch(n.type){
    case 'crystal':
      addCone(g,9,36,-8,15,0,0,{mat:crystalGlowMat},6);
      addCone(g,7,27,8,12,3,0,{mat:crystalGlowMat},6).rotation.z=-0.18;
      addCone(g,6,22,1,10,-8,0,{mat:crystalGlowMat},6).rotation.x=0.2;
      addGlow(g,56,0x57c7ff,0.4,0,16,0);
      break;
    case 'thermal':
      addCone(g,9,28,-7,12,0,0,{mat:thermalGlowMat},6);
      addCone(g,7,21,8,9,2,0,{mat:thermalGlowMat},6).rotation.z=-0.2;
      addGlow(g,48,0xff9c42,0.45,0,13,0);
      break;
    case 'ice':
      addCone(g,12,36,0,17,0,0xbfecff,{transparent:true,opacity:0.9,emissive:0x2a5a76,ei:0.5},6);
      addCone(g,8,24,13,11,4,0xa8d8f0,{transparent:true,opacity:0.9},5).rotation.z=-0.22;
      break;
    case 'radsand':
      addCyl(g,21,24,6,0,3,0,0x7fe84d,{emissive:0x3f9c1d,ei:0.9},14);
      addCone(g,8,14,4,10,-3,0x9fe86a,{emissive:0x4caf2a,ei:0.8},7);
      addSprite(g,iconTex('☢'),0,24,0,20,0xbaff9a,0.95);
      break;
    case 'sand':
      addCone(g,23,11,0,5,0,0xe6cf9a,{},12);
      addCone(g,13,8,10,4,5,0xf4e3b5,{},10);
      break;
    case 'slime':
      addSph(g,11,0,7,0,0x5ec94a,{emissive:0x1d5a14,ei:0.5});
      addSph(g,7,-9,5,4,0x6fd656,{emissive:0x1d5a14,ei:0.5});
      addSph(g,6,9,4,-4,0x8fe87a,{emissive:0x1d5a14,ei:0.5});
      break;
    case 'metal':
      addBox(g,32,12,20,0,7,0,0xa86b42);
      addBox(g,20,11,16,-3,17,0,0xc98a5a).rotation.y=0.5;
      addCyl(g,9,9,5,15,4,8,0x8a5636,{},12);
      break;
    case 'alloy':
      addBox(g,30,16,22,0,9,0,0x454c57,{emissive:0x0a1626,ei:0.6});
      addBox(g,18,12,14,4,20,0,0x59616f).rotation.y=-0.4;
      break;
    case 'cell':
      addBox(g,13,22,7,0,12,0,0xffd24d,{emissive:0x8a6414,ei:0.6});
      addBox(g,6,5,5,0,25,0,0x8a93a5);
      addGlow(g,34,0xffd24d,0.4,0,14,0);
      break;
    default: // stone
      {const m1=addMesh(g,nodeRockGeo,mat(0x8d939e),0,8,0); m1.scale.set(1.25,0.7,1); m1.rotation.y=1;
       const m2=addMesh(g,nodeRockGeo,mat(0xaab0ba),13,6,6); m2.scale.set(0.7,0.5,0.7); m2.rotation.y=3;}
  }
  return g;
}
const nodeGroup=new THREE.Group(); scene.add(nodeGroup);
let nodeMeshes=new Map(), nodeSig=null;
function nodesSignature(nodes){
  let h=nodes.length;
  for(const n of nodes)h=(h*31+((n.id*7)|0)+Math.round(n.x*3+n.y^0))|0;
  return h;
}
function syncNodes(G){
  const sig=nodesSignature(G.nodes);
  if(sig!==nodeSig){
    nodeSig=sig;
    nodeGroup.clear(); nodeMeshes.clear();
    for(const n of G.nodes){
      const g=buildNodeMesh(n);
      g.position.set(n.x,0.5,n.y); g.rotation.y=n.seed||0;
      nodeGroup.add(g); nodeMeshes.set(n.id,g);
    }
  }
  for(const n of G.nodes){
    const g=nodeMeshes.get(n.id); if(!g)continue;
    const s=n.amt<=0?0.3:(0.72+0.28*(n.amt/n.max));
    if(Math.abs((g.userData.lastScale||0)-s)>0.001){g.scale.set(s,s*0.85+0.15,s);g.userData.lastScale=s;}
  }
}

/* ---------- Постройки ---------- */
function buildingHeight(b){
  const d=API.BUILD_MAP[b.type];
  if(b.type==='lander')return 84;
  if(!d)return 42;
  if(d.floor)return 10;
  switch(d.kind){
    case 'wall': case 'wallH': case 'glassW': return 56;
    case 'column': return 70;
    case 'door': return 58;
    case 'doorH': return 68;
    case 'solar': return 46;
    case 'battery': return 42;
    case 'lamp': return (d.light||160);
    case 'bed': return 28;
    case 'chest': return 38;
  }
  if(d.prod)return 58;
  if(d.gen)return 52;
  return 44;
}
const stationCols={drill:0x8a7a4a,separator:0x5a6a8c,extractor:0x2b6a8f,sandfilter:0x9c8658,icedrill:0x6a9cc4,smelter:0x8c4a2b,compressor:0x5a7a4a,glassSt:0x4a7a8c,chem:0x6a4a8c,loom:0x8c5a7a,assembler:0x4a5a8c,processor:0x3f6b35};
function buildDoor(g,b,def,dyn){
  const w=b.w,h=b.h,kind=def.kind;
  const H=kind==='doorH'?60:50;
  const panelColor=b.type==='doorH'||b.type==='airlock'?0x3f8fb8:(b.type==='doorR'?0x7a8494:0x8a6a45);
  const thick=Math.min(w,h)*0.34;
  let panel;
  if(w>=h){
    addBox(g,9,H,h*0.92,-(w/2-4),7+H/2,0,0x39415a);
    addBox(g,9,H,h*0.92,(w/2-4),7+H/2,0,0x39415a);
    addBox(g,w,10,h*0.92,0,7+H+3,0,kind==='doorH'?0x2b6a8f:0x4d5566);
    panel=addBox(g,w*0.8,H-4,thick,0,7+(H-4)/2,0,panelColor,kind==='doorH'?{emissive:0x0d3a4d,ei:0.7}:{});
    dyn.slide={axis:'x',base:0,amount:w*0.5};
  }else{
    addBox(g,w*0.92,H,9,0,7+H/2,-(h/2-4),0x39415a);
    addBox(g,w*0.92,H,9,0,7+H/2,(h/2-4),0x39415a);
    addBox(g,w*0.92,10,h,0,7+H+3,0,kind==='doorH'?0x2b6a8f:0x4d5566);
    panel=addBox(g,thick,H-4,h*0.8,0,7+(H-4)/2,0,panelColor,kind==='doorH'?{emissive:0x0d3a4d,ei:0.7}:{});
    dyn.slide={axis:'z',base:0,amount:h*0.5};
  }
  addBox(panel,panel.geometry.parameters.width*0.5,5,4,0,0,thick/2+2,0xffd24d);
  dyn.panel=panel;
  if(kind==='doorH'){
    const lm=dynMat(0xff5c5c,0xff2222,1.4);
    addSph(g,4.5,w>=h?w/2-8:0,7+H+9,w>=h?0:h/2-8,0,{mat:lm});
    dyn.doorLightMat=lm;
  }
}
function buildAirlock(g,b,def,dyn){
  const w=b.w,h=b.h;
  const glassM=mat(0x9fd8ff,{transparent:true,opacity:0.32,emissive:0x1d4a63,ei:0.6});
  for(const [cx,cz] of [[-1,-1],[1,-1],[-1,1],[1,1]])addBox(g,9,58,9,cx*(w/2-5),36,cz*(h/2-5),0x39415a);
  addBox(g,w,8,h*0.12,0,64,-(h/2-4),0x2b6a8f); addBox(g,w,8,h*0.12,0,64,(h/2-4),0x2b6a8f);
  addBox(g,w*0.12,8,h,-(w/2-4),64,0,0x2b6a8f); addBox(g,w*0.12,8,h,(w/2-4),64,0,0x2b6a8f);
  addBox(g,w-10,46,3,0,34,-(h/2-2),0,{mat:glassM});
  addBox(g,3,46,h-10,-(w/2-2),34,0,0,{mat:glassM});
  addBox(g,3,46,h-10,(w/2-2),34,0,0,{mat:glassM});
  const panel=addBox(g,44,52,6,-w/4+22,33,h/2-3,0x3f8fb8,{emissive:0x0d3a4d,ei:0.7});
  dyn.panel=panel; dyn.slide={axis:'x',base:panel.position.x,amount:34};
  const lm=dynMat(0xff5c5c,0xff2222,1.4); addSph(g,5,0,72,h/2-4,0,{mat:lm}); dyn.doorLightMat=lm;
}
function buildLander(g,dyn){
  const body=addCyl(g,26,26,150,0,36,0,0xaab3c5,{},18); body.rotation.z=Math.PI/2;
  const nose=addCone(g,26,46,96,36,0,0xc8d2e2,{},18); nose.rotation.z=-Math.PI/2;
  const tail=addCone(g,22,30,-88,36,0,0x8a93a5,{},14); tail.rotation.z=Math.PI/2;
  const band=addCyl(g,27,27,12,8,36,0,0xe07f13,{},18); band.rotation.z=Math.PI/2;
  for(let i=0;i<3;i++){
    const hold=new THREE.Group(); hold.rotation.x=i*Math.PI*2/3; g.add(hold);
    addBox(hold,30,28,4,-70,50,0,0xe07f13);
  }
  const cock=addSph(g,14,44,54,0,0x57c7ff,{emissive:0x1d6a9c,ei:0.8}); cock.scale.set(1.2,0.8,1);
  for(const [lx,lz] of [[-46,-20],[46,-20],[-46,20],[46,20]]){
    const leg=addBox(g,6,34,6,lx,12,lz,0x5b6577); leg.rotation.z=lx<0?0.3:-0.3;
  }
  const wing=new THREE.Group(); wing.position.set(-16,44,-38); wing.rotation.x=0.5; g.add(wing);
  addBox(wing,74,3,36,0,0,-14,0x1d4e89,{emissive:0x0a2440,ei:0.7});
  const lm=dynMat(0xff5c5c,0xff2222,1.6); addSph(g,5,0,66,0,0,{mat:lm}); dyn.landerLightMat=lm;
  const lab=makeLabel('ГОРИЗОНТ-7 ⚡+40',17,'#ffd9a0'); lab.position.set(0,92,0); g.add(lab);
}
function buildBuildingMesh(b){
  const def=API.BUILD_MAP[b.type];
  const g=new THREE.Group(); const dyn={};
  if(b.type==='lander'){ buildLander(g,dyn); g.userData.dyn=dyn; return g; }
  const w=b.w,h=b.h,kind=def.kind;
  if(def.floor&&kind!=='furn'){
    const fc=b.type==='floorH'?0x54606e:0x767c88;
    addBox(g,w,7,h,0,3.5,0,fc);
    if(b.type==='floorH'){
      const em={emissive:0x2a9fd8,ei:1.1};
      addBox(g,w,1.8,3,0,7.4,-(h/2-2),0x57c7ff,em); addBox(g,w,1.8,3,0,7.4,(h/2-2),0x57c7ff,em);
      addBox(g,3,1.8,h, -(w/2-2),7.4,0,0x57c7ff,em); addBox(g,3,1.8,h,(w/2-2),7.4,0,0x57c7ff,em);
    }
    if(b.type==='stairs')for(let i=-1;i<=1;i++)addBox(g,w-6,4,9,0,8+i*3,i*12,0x5a6270);
    if(b.type==='rail')addBox(g,w,4,4,0,12,0,0x9aa5b8);
    if(b.type==='wireline')addBox(g,w,3,5,0,9,0,0xd98a4a);
    g.userData.dyn=dyn; return g;
  }
  addBox(g,w,7,h,0,3.5,0,0x59616f); // платформа
  const H=54;
  switch(kind){
    case 'wall': case 'wallH': case 'glassW': case 'column':{
      if(kind==='column'){
        addCyl(g,20,23,10,0,12,0,0x6d7484,{},12);
        addCyl(g,14,16,58,0,44,0,0x8d97a8,{},12);
        addCyl(g,19,19,8,0,76,0,0x6d7484,{},12);
      }else if(kind==='glassW'){
        const gm=mat(0x9fd8ff,{transparent:true,opacity:0.35,emissive:0x1d4a63,ei:0.7});
        addBox(g,w,H,h,0,7+H/2,0,0,{mat:gm});
        addBox(g,w+3,7,h+3,0,7+H+2,0,0x39415a);
        addBox(g,w+3,6,h+3,0,10,0,0x39415a);
      }else{
        const col=b.type==='wallR'?0x6d7484:(kind==='wallH'?0x5d6a7a:0x8a8f9a);
        addBox(g,w,H,h,0,7+H/2,0,col);
        addBox(g,w+3,7,h+3,0,7+H+2,0,kind==='wallH'?0x2b6a8f:0x4d5566);
        if(b.type==='wallR')for(const [rx,rz] of [[-1,-1],[1,-1],[-1,1],[1,1]])addBox(g,6,6,6,rx*(w/2-7),7+H+3,rz*(h/2-7),0x39415a);
        if(kind==='wallH'){const em={emissive:0x2a9fd8,ei:1.4};addBox(g,w*0.5,2.5,2.5,0,7+H-6,h/2+1,0x57c7ff,em);addBox(g,w*0.5,2.5,2.5,0,7+H-6,-(h/2+1),0x57c7ff,em);}
      }
      break;}
    case 'door': case 'doorH':{
      if(b.type==='airlock')buildAirlock(g,b,def,dyn); else buildDoor(g,b,def,dyn);
      break;}
    case 'bed':{
      addBox(g,w,14,h,0,14,0,0x3a5a8c);
      addBox(g,w-6,9,h-6,0,24,0,0xdfe8ff);
      addBox(g,w-8,5,h*0.42,0,29,h*0.2,0x7aa2d9);
      addBox(g,w*0.62,6,15,0,29,-(h/2-10),0xffffff);
      break;}
    case 'chest':{
      addBox(g,w,26,h,0,20,0,0x7a5a34);
      addBox(g,w+4,11,h+4,0,38,0,0xa87f4a);
      addBox(g,9,13,4,0,30,h/2+2,0xffd24d,{emissive:0x8a6414,ei:0.5});
      break;}
    case 'furn':{
      const cols=[0xc95a4a,0x4a90c9,0x77c95a,0xffd24d,0xb07bff];
      addBox(g,w,34,h,0,24,0,0x6b4f36);
      for(let i=0;i<3;i++){
        addBox(g,w-4,3,h-4,0,14+i*13,0,0x8a6a45);
        for(let j=0;j<3;j++)addBox(g,9,8,9,-w/3+j*w/3,20+i*13,(j%2?3:-3),cols[(b.uid+i*3+j)%5]);
      }
      break;}
    case 'lamp':{
      addCyl(g,3,4.5,buildingHeight(b)-16,0,(buildingHeight(b)-16)/2+7,0,0x9aa5b8,{},8);
      const lm=dynMat(0x6a727f,0xffca4a,0.1);
      addSph(g,b.type==='flood'?10:7.5,0,buildingHeight(b)-4,0,0,{mat:lm});
      dyn.lampMat=lm;
      const gl=new THREE.Sprite(lampGlowMat); gl.position.set(0,buildingHeight(b)-4,0);
      const ls=(def.light||170)*1.25; gl.scale.set(ls,ls,1); gl.visible=false; g.add(gl); dyn.glow=gl;
      break;}
    case 'alarm':{
      addCyl(g,10,13,12,0,13,0,0x5a3a3a,{},12);
      const am=dynMat(0xa33333,0xff2222,0.15); addSph(g,10,0,24,0,0,{mat:am}); dyn.alarmMat=am;
      break;}
    case 'camera':{
      addCyl(g,3,4,20,0,17,0,0x39415a,{},8);
      addBox(g,22,15,22,0,32,0,0x2c3444);
      const em=dynMat(0x57c7ff,0x2a9fd8,0.8); addSph(g,5,0,32,12,0,{mat:em}); dyn.eyeMat=em;
      break;}
    case 'monitor':{
      addBox(g,16,16,10,0,15,0,0x39415a);
      const sm=dynMat(0x0c2a1a,0x1d7a3a,0.15); addBox(g,w,36,h,0,40,0,0,{mat:sm}); dyn.screenMat=sm;
      break;}
    case 'solar':{
      for(const lx of [-w/4,w/4])addBox(g,5,22,5,lx,17,h*0.22,0x5b4a36);
      const sub=new THREE.Group(); sub.position.set(0,26,0); sub.rotation.x=-0.46; g.add(sub);
      addBox(sub,w,3,h,0,0,0,0x1d4e89,{emissive:0x0a2440,ei:0.8});
      for(let i=1;i<4;i++)addBox(sub,w,1.2,2.4,0,2,-h/2+i*h/4,0x57c7ff,{emissive:0x2a9fd8,ei:0.8});
      break;}
    case 'thermalG': case 'radioG':{
      const hot=kind==='thermalG';
      addBox(g,w,32,h,0,23,0,hot?0x6b3a2a:0x3d4a3a);
      addCyl(g,6,8,30,-w/4,52,-h/4,0x2c211c,{},10);
      const cm=dynMat(hot?0xff9c42:0x8dff57,hot?0xd85a1d:0x3f9c1d,0.2);
      addSph(g,11,0,32,h/2-4,0,{mat:cm}); dyn.coreMat=cm;
      break;}
    case 'battery':{
      addBox(g,w,34,h,0,24,0,0x31517a);
      addBox(g,w*0.7,7,h*0.7,0,44,0,0x222c3d);
      addCyl(g,4,4,8,-w/5,50,0,0x9aa5b8,{},8); addCyl(g,4,4,8,w/5,50,0,0x9aa5b8,{},8);
      const bgGeo=new THREE.BoxGeometry(1,3.5,3.5); bgGeo.translate(0.5,0,0);
      const charge=new THREE.Mesh(bgGeo,dynMat(0x4dff7a,0x1d8c3a,1.2));
      charge.position.set(-(w-16)/2+2,30,h/2+1); charge.castShadow=false; g.add(charge);
      addBox(g,w-14,5,2,0,30,h/2+0.5,0x101826);
      dyn.charge=charge; dyn.chargeW=w-16;
      break;}
    case 'distrib':{
      addBox(g,w,38,h,0,26,0,0x3d4a63);
      const m1=dynMat(0x8a9410,0x4dff7a,0.2), m2=dynMat(0xffd24d,0xffd24d,0.9);
      addSph(g,4,-11,50,h/2+1,0,{mat:m1}); addSph(g,4,10,50,h/2+1,0,{mat:m2});
      dyn.lightMats=[m1,m2];
      break;}
    case 'o2gen':{
      const gm=mat(0x7fb8d9,{transparent:true,opacity:0.72,emissive:0x1d4a63,ei:0.6});
      dyn.bubbles=[];
      for(const tx of [-13,13]){
        addCyl(g,10,10,46,tx,32,0,0,{mat:gm},14);
        addCyl(g,11,11,6,tx,57,0,0x39415a,{},14);
        for(let i=0;i<3;i++){const bs=addSph(g,2.6,tx+(i-1)*3,14+i*10,6,0xffffff,{transparent:true,opacity:0.75}); bs.castShadow=false; dyn.bubbles.push(bs);}
      }
      addBox(g,w,10,h,0,10,0,0x39415a);
      break;}
    case 'co2f':{
      addBox(g,w,38,h,0,26,0,0x5a6a7d);
      for(let i=0;i<3;i++)addBox(g,w-14,3.5,2.5,0,20+i*9,h/2+1,0x2c3444);
      break;}
    case 'heater':{
      addBox(g,w,26,h,0,20,0,0x5a3a2a);
      const cm=dynMat(0xff9c42,0xd85a1d,0.15);
      for(let i=0;i<3;i++)addBox(g,w-12,3,3,0,16+i*7,h/2+1,0,{mat:cm});
      dyn.coilMat=cm;
      break;}
    case 'condenser':{
      addBox(g,w,26,h,0,20,0,0x4a7a7d);
      addCyl(g,9,11,26,w/5,44,0,0xbfe9ff,{transparent:true,opacity:0.75,emissive:0x1d4a63,ei:0.5},12);
      break;}
    case 'repairSt':{
      addBox(g,w,30,h,0,22,0,0xdfe6f2);
      addBox(g,11,4,32,0,39,0,0xe33a3a);
      addBox(g,32,4,11,0,39,0,0xe33a3a);
      addBox(g,8,24,8,-(w/2-6),26,h/2+4,0x9aa5b8);
      addBox(g,8,24,8,(w/2-6),26,h/2+4,0x9aa5b8);
      break;}
    case 'sensor':{
      addCyl(g,3,4,24,0,19,0,0x39415a,{},8);
      const sm=dynMat(0x888888,0x4dff7a,0.2); addSph(g,5.5,0,34,0,0,{mat:sm}); dyn.sensorMat=sm;
      break;}
    case 'processor':{
      const hop=addCone(g,w*0.38,28,0,36,0,0x3f6b35,{},4); hop.rotation.x=Math.PI; hop.rotation.y=Math.PI/4;
      addBox(g,w*0.8,10,h*0.8,0,12,0,0x2c4a24);
      break;}
    default:{ // станции добычи и переработки
      const col=stationCols[kind]||0x66707f;
      addBox(g,w,32,h,0,23,0,col);
      addBox(g,w*0.88,6,h*0.88,0,42,0,0x2c3444);
      if(kind==='drill'||kind==='icedrill'){
        const cMain=kind==='icedrill'?0xa8d8f0:0xc7d2e4;
        for(const s of [-1,1]){const post=addBox(g,5,46,5,s*w/4,52,0,0x3a3428); post.rotation.z=s*0.32;}
        addBox(g,w*0.66,5,5,0,74,0,0x3a3428);
        const bit=new THREE.Group(); bit.position.set(0,68,0); g.add(bit);
        addCyl(bit,4.5,4.5,36,0,-18,0,0x8a93a5,{},10);
        const tip=addCone(bit,7,12,0,-40,0,cMain,{},10); tip.rotation.x=Math.PI;
        dyn.bit=bit;
      }else if(kind==='separator'){
        const spin=new THREE.Group(); spin.position.set(0,52,0); g.add(spin);
        const tor=addMesh(spin,new THREE.TorusGeometry(19,6,8,20,Math.PI),mat(0xb83a3a,{emissive:0x5a1414,ei:0.8}),0,0,0);
        tor.rotation.x=0.3; dyn.spin=spin;
      }else if(kind==='extractor'){
        addCone(g,10,34,-10,58,-6,0,{mat:crystalGlowMat},6);
        addCone(g,8,26,10,54,6,0,{mat:crystalGlowMat},6).rotation.z=-0.2;
        addCone(g,7,22,2,52,-10,0,{mat:crystalGlowMat},6).rotation.x=0.25;
      }else if(kind==='sandfilter'){
        const hop=addCone(g,20,24,0,52,0,0x9c8658,{},12); hop.rotation.x=Math.PI;
        addCyl(g,13,15,30,-w/4,30,h/4,0x5a6a7d,{},12);
      }else if(kind==='smelter'||kind==='glassSt'){
        addCyl(g,7,9,36,w/2-13,56,-h/4,0x2c211c,{},10);
        const fl=makeGlow(30,0xff9c42,0.75); fl.position.set(w/2-13,78,-h/4); fl.visible=false; g.add(fl); dyn.flame=fl;
      }else if(kind==='compressor'){
        addBox(g,6,34,6,-(w/2-8),44,0,0x39415a); addBox(g,6,34,6,(w/2-8),44,0,0x39415a);
        const press=addBox(g,w*0.62,11,h*0.62,0,52,0,0x8a93a5); dyn.press=press;
      }else if(kind==='chem'){
        addCyl(g,10,10,38,-w/5,58,0,0x7a5ac9,{transparent:true,opacity:0.85,emissive:0x2a145a,ei:0.5},12);
        addCyl(g,10,10,38,w/5,58,0,0x4ac9b8,{transparent:true,opacity:0.85,emissive:0x145a4a,ei:0.5},12);
      }else if(kind==='loom'){
        addBox(g,5,36,5,-(w/2-7),42,0,0x5a4636); addBox(g,5,36,5,(w/2-7),42,0,0x5a4636);
        for(let i=0;i<4;i++)addBox(g,w-16,2,2,0,36+i*6,0,0xe8e2d2);
      }else if(kind==='assembler'){
        addCyl(g,9,11,12,-w/4,48,-h/4,0x39415a,{},12);
        const arm=new THREE.Group(); arm.position.set(-w/4,54,-h/4); g.add(arm);
        addBox(arm,30,6,6,13,6,0,0x9aa5b8);
        addBox(arm,6,20,6,26,-6,0,0xffd24d);
        dyn.arm=arm;
      }
      break;}
  }
  const topY=buildingHeight(b);
  if(def.icon&&(def.prod||def.gen||['o2gen','co2f','repairSt','condenser','heater','distrib'].includes(kind))){
    addSprite(g,iconTex(def.icon),0,topY+22,0,27);
  }
  if(def.prod){
    const bar=makeBar(Math.max(42,w*0.92),7,0x57c7ff); bar.position.set(0,topY+40,0); g.add(bar); dyn.prodBar=bar;
    const bs=addSprite(g,iconTex('📦'),w/2-2,topY+24,-h/2+6,21); bs.visible=false; dyn.bufferIcon=bs;
  }
  if(def.e||def.gen){
    const pm=dynMat(0xff5c5c,0xaa1111,1.2);
    addSph(g,5,w/2-7,topY+6,-h/2+7,0,{mat:pm}); dyn.powerMat=pm;
  }
  if(b.maxHp){
    const bar=makeBar(Math.max(46,Math.max(w,h)*0.85),8,0x4dff7a); bar.position.set(0,topY+54,0); bar.visible=false; g.add(bar); dyn.hpBar=bar;
  }
  if(b.built<1){
    const eg=new THREE.EdgesGeometry(new THREE.BoxGeometry(w+4,topY+8,h+4));
    const lines=new THREE.LineSegments(eg,new THREE.LineBasicMaterial({color:0xffd24d,transparent:true,opacity:0.85}));
    lines.position.y=(topY+8)/2; g.add(lines); dyn.edges=lines;
  }
  g.userData.dyn=dyn;
  return g;
}
const buildingMap=new Map();
let hubSig='';
function updateBuildingMesh(rec,b,dt,t){
  const g=rec.g, dyn=g.userData.dyn||{}, def=API.BUILD_MAP[b.type];
  g.position.set(b.x,0,b.y);
  g.scale.y=0.12+0.88*clamp(b.built,0,1);
  if(dyn.edges)dyn.edges.visible=b.built<1;
  if(dyn.panel&&dyn.slide){
    if(dyn.slide.axis==='x')dyn.panel.position.x=dyn.slide.base+(b.openAnim||0)*dyn.slide.amount;
    else dyn.panel.position.z=dyn.slide.base+(b.openAnim||0)*dyn.slide.amount;
  }
  if(dyn.doorLightMat){dyn.doorLightMat.color.setHex(b.isOpen?0x4dff7a:0xff5c5c);dyn.doorLightMat.emissive.setHex(b.isOpen?0x1d8c3a:0xaa1111);}
  if(dyn.lampMat){dyn.lampMat.emissiveIntensity=b.active?2.4:0.06;dyn.lampMat.color.setHex(b.active?0xffe27a:0x6a727f);}
  if(dyn.glow)dyn.glow.visible=!!b.active&&b.built>=1;
  if(dyn.alarmMat)dyn.alarmMat.emissiveIntensity=b.active&&(Math.sin(t*9)>0)?2.4:0.15;
  if(dyn.eyeMat)dyn.eyeMat.emissiveIntensity=b.active?1.6:0.2;
  if(dyn.screenMat)dyn.screenMat.emissiveIntensity=b.active?1.3:0.12;
  if(dyn.coreMat)dyn.coreMat.emissiveIntensity=b.active?2.1:0.18;
  if(dyn.coilMat)dyn.coilMat.emissiveIntensity=b.active?2.0:0.12;
  if(dyn.sensorMat)dyn.sensorMat.emissiveIntensity=b.active&&Math.sin(t*6)>0?2.2:0.2;
  if(dyn.charge){const G=API.getG();dyn.charge.scale.x=Math.max(0.001,dyn.chargeW*(G.baseE.cap?G.baseE.stored/G.baseE.cap:0));}
  if(dyn.bubbles&&b.active)dyn.bubbles.forEach((m,i)=>{m.position.y=12+((t*17+i*13)%38);});
  if(dyn.bit&&b.active)dyn.bit.rotation.y+=dt*7;
  if(dyn.spin&&b.active)dyn.spin.rotation.y+=dt*2.6;
  if(dyn.press)dyn.press.position.y=52+(b.active?Math.abs(Math.sin(t*3.2))*9:0);
  if(dyn.arm&&b.active)dyn.arm.rotation.y=Math.sin(t*1.5)*0.95;
  if(dyn.flame){dyn.flame.visible=!!b.active;const s=27+Math.sin(t*13+b.uid)*6;dyn.flame.scale.set(s,s,1);}
  if(dyn.lightMats){dyn.lightMats[0].emissiveIntensity=b.built>=1&&Math.sin(t*5)>0?2:0.15;dyn.lightMats[1].emissiveIntensity=b.built>=1&&Math.sin(t*5)<=0?2:0.15;}
  if(dyn.landerLightMat)dyn.landerLightMat.emissiveIntensity=Math.sin(t*4)>0?2.2:0.2;
  if(dyn.powerMat){const on=!!b.active;dyn.powerMat.color.setHex(on?0x4dff7a:0xff5c5c);dyn.powerMat.emissive.setHex(on?0x1d8c3a:0xaa1111);}
  if(dyn.prodBar&&def&&def.prod){
    const cyc=def.prod.cycle*0.6;
    dyn.prodBar.visible=!!b.active&&b.built>=1;
    setBar(dyn.prodBar,clamp(b.timer/cyc,0,1));
    dyn.prodBar.quaternion.copy(camera.quaternion);
  }
  if(dyn.bufferIcon){
    const n=API.bufferTotal(b);
    dyn.bufferIcon.visible=n>0;
    if(n>0){const s=20+Math.sin(t*5+b.uid)*2.5;dyn.bufferIcon.scale.set(s,s,1);}
  }
  if(dyn.hpBar){
    const G=API.getG();const p=G.player;
    const near=Math.hypot(b.x-p.x,b.y-p.y)<780;
    dyn.hpBar.visible=b.hp<b.maxHp*0.99&&near;
    if(dyn.hpBar.visible){const f=b.hp/b.maxHp;setBar(dyn.hpBar,f,f>0.35?0x4dff7a:0xff5c5c);dyn.hpBar.quaternion.copy(camera.quaternion);}
  }
}
function syncBuildings(G,dt,t){
  const seen=new Set(); let hs='';
  for(const b of G.buildings){
    seen.add(b.uid);
    if(b.type==='lander'||b.type==='distrib')hs+=b.uid+',';
    let rec=buildingMap.get(b.uid);
    if(!rec){const grp=buildBuildingMesh(b);scene.add(grp);rec={g:grp};buildingMap.set(b.uid,rec);}
    updateBuildingMesh(rec,b,dt,t);
  }
  hubSig=hs;
  for(const [uid,rec] of [...buildingMap.entries()])if(!seen.has(uid)){scene.remove(rec.g);buildingMap.delete(uid);}
}

/* ---------- Мобы (3D модели) ---------- */
function lerpAngle(a,b,t){let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return a+d*t;}
function limbPivot(parent,w,h,d,x,y,z,color,o){
  const piv=new THREE.Group(); piv.position.set(x,y,z); parent.add(piv);
  addBox(piv,w,h,d,0,-h/2+3,0,color,o);
  return piv;
}
function buildGolemBody(m,isBoss,isGold){
  const body=new THREE.Group(); const dyn={bodyG:body};
  const bodyCol=isBoss?0x3f7fbf:(isGold?0xc9a83a:0x4d7fa8);
  const rockCol=isBoss?0x35506e:(isGold?0x8a7420:0x3d5a76);
  dyn.legL=limbPivot(body,11,26,10,-2,27,-9,rockCol);
  dyn.legR=limbPivot(body,11,26,10,-2,27,9,rockCol);
  addBox(dyn.legL,16,7,11,3,-24,0,rockCol); addBox(dyn.legR,16,7,11,3,-24,0,rockCol);
  dyn.armL=limbPivot(body,11,32,11,4,53,-20,bodyCol);
  dyn.armR=limbPivot(body,11,32,11,4,53,20,bodyCol);
  addBox(dyn.armL,13,13,13,3,-30,0,rockCol); addBox(dyn.armR,13,13,13,3,-30,0,rockCol);
  const torso=addCyl(body,17,24,34,0,43,0,bodyCol,{},4); torso.rotation.y=Math.PI/4;
  addBox(body,10,22,28,15,44,0,rockCol);
  const coreMat=dynMat(isGold?0xffd24d:0x57c7ff,isGold?0xaa7714:0x2a9fd8,1.8);
  const core=addMesh(body,GOCT(isBoss?11:8),coreMat,19,44,0); core.rotation.z=0.4; dyn.coreMat=coreMat;
  addBox(body,20,19,20,6,68,0,rockCol);
  const eyeMat=mat(0xff5c5c,{emissive:0xdd2222,ei:1.8});
  addSph(body,2.7,16,70,-5,0,{mat:eyeMat}); addSph(body,2.7,16,70,5,0,{mat:eyeMat});
  addCone(body,6,20,0,62,-21,0,{mat:crystalGlowMat},5).rotation.x=0.45;
  addCone(body,6,20,0,62,21,0,{mat:crystalGlowMat},5).rotation.x=-0.45;
  if(isBoss||isGold){
    for(let i=-1;i<=1;i++){const c=addCone(body,5,20,2,82,i*8,0,{mat:crystalGlowMat},5); c.rotation.z=i*0.25;}
  }
  if(isBoss){
    for(let i=0;i<3;i++){const c=addCone(body,7,30,-16,56+i*2,-14+i*14,0,{mat:crystalGlowMat},5); c.rotation.z=0.75;}
  }
  return dyn;
}
function buildCrabBody(m){
  const body=new THREE.Group(); const dyn={bodyG:body};
  const hiddenG=new THREE.Group(); body.add(hiddenG);
  const r1=addMesh(hiddenG,nodeRockGeo,mat(0x7d7466),0,10,0); r1.scale.set(1.3,0.75,1.1); r1.rotation.y=1;
  const r2=addMesh(hiddenG,nodeRockGeo,mat(0x8f8576),8,15,-4); r2.scale.set(0.7,0.45,0.7); r2.rotation.y=3;
  const activeG=new THREE.Group(); body.add(activeG);
  const bg=new THREE.Group(); activeG.add(bg); dyn.crabBody=bg;
  const shell=addSph(bg,16,0,13,0,0x9a8f7a,{emissive:0x3a3428,ei:0.4}); shell.scale.set(1.3,0.55,1.05);
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const leg=addBox(bg,4,4,24,10-i*11,7,s*20,0x6a6050);
      leg.rotation.y=s*(0.85-i*0.35);
    }
    const claw=new THREE.Group(); claw.position.set(19,13,s*15); bg.add(claw);
    addSph(claw,9,4,0,0,0x9a8f7a);
    const pin=addCone(claw,5,14,12,2,s*3,0xb5a98d,{},6); pin.rotation.z=-1.1;
    if(s<0)dyn.clawL=claw; else dyn.clawR=claw;
    // глаза на стебельках
    addCyl(bg,1.8,1.8,9,15,22,s*6,0x6a6050,{},6);
    addSph(bg,3.2,16,27,s*6,0xff5c5c,{emissive:0xdd2222,ei:1.4});
  }
  dyn.hiddenG=hiddenG; dyn.activeG=activeG;
  return dyn;
}
function buildEagleBody(m){
  const body=new THREE.Group(); const dyn={bodyG:body};
  const metal=0xc0c6d4;
  const bd=addCone(body,9.5,36,0,0,0,metal,{emissive:0x222a38,ei:0.5},10); bd.rotation.z=-Math.PI/2;
  addSph(body,7.5,17,2,0,0xdfe6f2);
  const beak=addCone(body,4,13,27,1,0,0xffd24d,{},7); beak.rotation.z=-Math.PI/2;
  const eyeM=mat(0xff5c5c,{emissive:0xdd2222,ei:1.6});
  addSph(body,2.4,20,4,-5,0,{mat:eyeM}); addSph(body,2.4,20,4,5,0,{mat:eyeM});
  addBox(body,16,2.5,20,-22,1,0,0x8a93a5);
  for(const s of [-1,1]){
    const piv=new THREE.Group(); piv.position.set(0,4,s*6); body.add(piv);
    const wm=addBox(piv,22,2,s*36,-3,0,s*18,s<0?metal:0xaeb6c6);
    wm.castShadow=true;
    addBox(piv,10,4,5,8,-4,s*6,0x6a727f);
    if(s<0)dyn.wingL=piv; else dyn.wingR=piv;
  }
  return dyn;
}
function buildSharkBody(m){
  const body=new THREE.Group(); const dyn={bodyG:body};
  const bg=new THREE.Group(); body.add(bg); dyn.sharkBody=bg;
  const b=addSph(bg,15,0,10,0,0xc9b183,{emissive:0x2a2114,ei:0.4}); b.scale.set(2.1,0.8,0.95);
  const snout=addCone(bg,9,18,29,10,0,0xbfa77e,{},10); snout.rotation.z=-Math.PI/2;
  const tail=new THREE.Group(); tail.position.set(-27,10,0); bg.add(tail);
  addBox(tail,18,3,4,-9,0,0,0xbfa77e);
  addBox(tail,16,3,20,-14,0,0,0xbfa77e);
  const tf=addBox(tail,14,18,3,-16,7,0,0xa8905e); tf.rotation.z=0.25;
  dyn.tail=tail;
  const dorsal=addCone(bg,8,19,1,24,0,0xc9554a,{},7); dorsal.scale.z=0.35;
  for(const s of [-1,1]){
    const fin=addBox(bg,14,2.5,16,10,4,s*15,0xbfa77e); fin.rotation.y=s*0.5; fin.rotation.x=s*0.35;
    addSph(bg,3,20,13,s*10,0x14181f,{});
  }
  for(let i=-1;i<=1;i++){const tooth=addCone(bg,2,6,34,4,i*5,0xffffff,{},5); tooth.rotation.x=Math.PI;}
  return dyn;
}
function buildNightBody(m){
  const body=new THREE.Group(); const dyn={bodyG:body};
  const pur=0x7b5cff;
  const b=addSph(body,9,0,0,0,pur,{emissive:0x2a147a,ei:0.9}); b.scale.set(1.25,0.8,0.9);
  addSph(body,6.5,8,3,0,pur,{emissive:0x2a147a,ei:0.9});
  addCone(body,3,9,6,11,-4,pur,{},5).rotation.z=-0.3;
  addCone(body,3,9,6,11,4,pur,{},5).rotation.z=-0.3;
  const eyeM=mat(0xffe27a,{emissive:0xcc9914,ei:1.8});
  addSph(body,2.2,13,4,-3,0,{mat:eyeM}); addSph(body,2.2,13,4,3,0,{mat:eyeM});
  const tail=addCone(body,4,14,-13,-1,0,0x5a3fd6,{},6); tail.rotation.z=Math.PI/2;
  for(const s of [-1,1]){
    const piv=new THREE.Group(); piv.position.set(0,4,s*5); body.add(piv);
    addBox(piv,15,1.6,21,-2,0,s*10.5,0x8d76ff,{emissive:0x2a147a,ei:0.8});
    if(s<0)dyn.wingL=piv; else dyn.wingR=piv;
  }
  return dyn;
}
function buildMobMesh(m){
  const outer=new THREE.Group();
  let dyn;
  const isBoss=m.isBoss||m.type==='boss', isGold=m.type==='goldgolem';
  if(m.type==='crab')dyn=buildCrabBody(m);
  else if(m.type==='eagle')dyn=buildEagleBody(m);
  else if(m.type==='shark')dyn=buildSharkBody(m);
  else if(m.type==='night')dyn=buildNightBody(m);
  else dyn=buildGolemBody(m,isBoss,isGold);
  const inner=dyn.bodyG;
  inner.scale.setScalar(isBoss?1.8:(isGold?1.22:1));
  outer.add(inner);
  dyn.stars=addSprite(outer,iconTex('💫'),0,(isBoss?175:95),0,30); dyn.stars.visible=false;
  const barW=isBoss?190:(isGold?125:(m.type==='golem'?72:(m.type==='shark'?64:(m.type==='eagle'?52:(m.type==='crab'?54:38)))));
  const bar=makeBar(barW,isBoss?12:8,isBoss?0xff5c5c:0xff9c42);
  bar.position.set(0,isBoss?185:(isGold?118:(m.type==='golem'?210:(m.type==='crab'?46:(m.type==='night'?42:52)))),0);
  bar.visible=false; outer.add(bar); dyn.bar=bar;
  if(isBoss||isGold){
    const lab=makeLabel(API.MOBTYPES[m.type].name,isBoss?21:16,isBoss?'#ffb3b3':'#ffe27a');
    lab.position.set(0,isBoss?222:142,0); outer.add(lab); dyn.label=lab;
  }
  if(isBoss){
    const shield=new THREE.Mesh(new THREE.SphereGeometry(62,18,12),new THREE.MeshBasicMaterial({color:0x57c7ff,transparent:true,opacity:0.16,wireframe:true,depthWrite:false}));
    shield.position.y=78; shield.visible=false; outer.add(shield); dyn.shield=shield;
  }
  scene.add(outer);
  return {g:outer,dyn,face:0,phase:0};
}
const _q1=new THREE.Quaternion(), _upAxis=new THREE.Vector3(0,1,0);
function billboardBar(bar,parentYaw){
  _q1.setFromAxisAngle(_upAxis,-parentYaw);
  bar.quaternion.copy(_q1).multiply(camera.quaternion);
}
function updateMobMesh(rec,m,dt,t){
  const g=rec.g,dyn=rec.dyn;
  const speedMag=Math.hypot(m.vx,m.vy);
  let y=0;
  if(m.type==='eagle')y=60+Math.sin(m.anim*3)*11;
  else if(m.type==='night')y=32+Math.sin(m.anim*5)*7;
  else if(m.type==='shark')y=API.inWater(m.x,m.y)?1:17+Math.abs(Math.sin(m.anim*6))*11;
  g.position.set(m.x,y,m.y);
  if(speedMag>4)rec.face=lerpAngle(rec.face,-Math.atan2(m.vy,m.vx),1-Math.exp(-10*dt));
  g.rotation.set(0,rec.face,0);
  rec.phase+=dt*speedMag*0.055;
  const sw=Math.sin(rec.phase||0), stunned=m.stunT>0;
  if(dyn.legL){dyn.legL.rotation.z=stunned?0.12:sw*0.55;dyn.legR.rotation.z=stunned?0.12:-sw*0.55;}
  if(dyn.armL){dyn.armL.rotation.z=stunned?0.95:-sw*0.45;dyn.armR.rotation.z=stunned?0.95:sw*0.45;}
  if(dyn.clawL){const snap=Math.sin(m.anim*6)>0.3?0.55:0.12;dyn.clawL.rotation.x=snap;dyn.clawR.rotation.x=-snap;}
  if(dyn.crabBody&&m.state!=='hidden')dyn.crabBody.position.y=Math.abs(Math.sin(m.anim*9))*2.5;
  if(dyn.hiddenG){const hid=m.state==='hidden';dyn.hiddenG.visible=hid;dyn.activeG.visible=!hid;}
  if(dyn.wingL){const f=Math.sin(m.anim*(m.type==='night'?16:11))*(m.type==='night'?0.85:0.65);dyn.wingL.rotation.x=f;dyn.wingR.rotation.x=-f;}
  if(dyn.tail)dyn.tail.rotation.y=Math.sin(m.anim*7)*0.5;
  if(dyn.sharkBody)dyn.sharkBody.rotation.z=!API.inWater(m.x,m.y)?Math.sin(m.anim*6)*0.16:0;
  if(dyn.coreMat)dyn.coreMat.emissiveIntensity=1.6+Math.sin(t*4+m.uid)*0.5;
  if(dyn.stars)dyn.stars.visible=stunned;
  if(dyn.shield){const on=m.isBoss&&!API.getG().obelisk.green&&!API.getG().bossDefeated;dyn.shield.visible=on;if(on){const s=1+Math.sin(t*3)*0.04;dyn.shield.scale.setScalar(s);}}
  // полоса здоровья
  const G=API.getG(),p=G.player;
  const nearP=Math.hypot(m.x-p.x,m.y-p.y)<950;
  const showBar=(m.isBoss||m.type==='goldgolem'||(nearP&&m.hp<m.maxHp));
  dyn.bar.visible=showBar;
  if(showBar){setBar(dyn.bar,m.hp/m.maxHp,m.isBoss?0xff5c5c:0xff9c42);billboardBar(dyn.bar,g.rotation.y);}
  if(dyn.label)dyn.label.visible=Math.hypot(m.x-p.x,m.y-p.y)<1800;
}
const mobMap=new Map();
function syncMobs(G,dt,t){
  const seen=new Set();
  for(const m of G.mobs){
    seen.add(m.uid);
    let rec=mobMap.get(m.uid);
    if(!rec){rec=buildMobMesh(m);mobMap.set(m.uid,rec);}
    updateMobMesh(rec,m,dt,t);
  }
  for(const [uid,rec] of [...mobMap.entries()])if(!seen.has(uid)){scene.remove(rec.g);mobMap.delete(uid);}
}

/* ---------- Игрок и дрон ---------- */
const playerMats=[];
function pMat(color,o){
  o=o||{};
  const m=new THREE.MeshLambertMaterial({color,emissive:o.emissive||0x000000,emissiveIntensity:o.ei||1});
  playerMats.push(m); return m;
}
let playerGroup=null,playerDyn=null,playerShadow=null,droneGroup=null;
function buildWeaponGroups(hand,dyn){
  const gun=pMat(0x9aa5b8),dark=pMat(0x39415a),gold=pMat(0xffd24d,{emissive:0x8a6414,ei:0.5}),
        pur=pMat(0x7a4ac9,{emissive:0x3a1a7a,ei:1.1}),blade=pMat(0xbfe9ff,{emissive:0x2a9fd8,ei:1.2});
  function wg(mzx,mzy){
    const w=new THREE.Group(); hand.add(w);
    const mz=makeGlow(22,0xffe27a,0.95); mz.position.set(mzx,mzy,0); mz.visible=false; w.add(mz);
    dyn.muzzles.push(mz); return w;
  }
  { const w=wg(21,0); addBox(w,18,7,7,9,0,0,0,{mat:gun}); addBox(w,10,4,5,3,5,0,0,{mat:dark}); dyn.weaponGroups.blaster=w; }
  { const w=wg(38,1); addBox(w,24,9,8,12,0,0,0,{mat:gun}); const bar=addCyl(w,3,3,16,27,1,0,0,{mat:dark},8); bar.rotation.z=Math.PI/2; addBox(w,5,6,6,35,1,0,0,{mat:gold}); dyn.weaponGroups.revolver=w; }
  { const w=wg(36,2); addBox(w,30,13,11,15,0,0,0,{mat:dark}); addSph(w,7,32,2,0,0,{mat:pur}); addBox(w,14,5,13,8,8,0,0,{mat:pur}); dyn.weaponGroups.gravgun=w; }
  { const w=wg(48,6); addBox(w,11,4,4,4,0,0,0,{mat:dark}); const bl=addBox(w,38,1.8,5,27,3,0,0,{mat:blade}); bl.rotation.z=0.13; addBox(w,3,9,9,10,1,0,0,{mat:gold}); dyn.weaponGroups.katana=w; }
  { const w=wg(29,0); const c1=addCyl(w,9,9,14,10,0,0,0,{mat:dark},12); c1.rotation.z=Math.PI/2; const c2=addCone(w,12,10,21,0,0,0,{mat:gun},12); c2.rotation.z=-Math.PI/2; addSph(w,4,26,0,0,0x57c7ff,{emissive:0x2a9fd8,ei:1.6,mat:pMat(0x57c7ff,{emissive:0x2a9fd8,ei:1.6})}); dyn.weaponGroups.acoustic=w; }
  { const w=wg(18,7); addBox(w,14,10,10,8,0,0,0,{mat:gun}); addSph(w,5,18,3,0,0,{mat:pMat(0x9df,{emissive:0x2a9fd8,ei:2})}); dyn.weaponGroups.holo=w; }
}
function buildDrone(){
  const g=new THREE.Group(); const dyn={rotors:[]};
  const b=addSph(g,11,0,0,0,0xc7d2e4,{emissive:0x1d3a5c,ei:0.5}); b.scale.set(1.35,0.62,1);
  addSph(g,4.5,13,0,0,0x57c7ff,{emissive:0x2a9fd8,ei:2});
  addBox(g,14,9,12,0,-9,0,0xe07f13);
  for(const s of [-1,1]){
    const rot=new THREE.Group(); rot.position.set(0,7,s*15); g.add(rot);
    addBox(rot,30,1.4,4.5,0,0,0,0x39415a);
    addBox(rot,4.5,1.4,30,0,0,0,0x39415a);
    dyn.rotors.push(rot);
  }
  const gl=makeGlow(26,0x57c7ff,0.5); gl.position.y=-12; g.add(gl);
  g.userData.dyn=dyn;
  return g;
}
function buildPlayer(){
  const g=new THREE.Group(); const dyn={weaponGroups:{},muzzles:[]};
  const white=pMat(0xeef2f8),dark=pMat(0x39415a),orange=pMat(0xe07f13),skin=pMat(0xd8e2f2);
  dyn.legL=limbPivot(g,9,24,9,-2,25,-7,0,{mat:dark});
  dyn.legR=limbPivot(g,9,24,9,-2,25,7,0,{mat:dark});
  addBox(dyn.legL,13,6,10,3,-23,0,0,{mat:dark}); addBox(dyn.legR,13,6,10,3,-23,0,0,{mat:dark});
  addBox(g,22,28,26,0,41,0,0,{mat:white});
  addBox(g,23,6,27,0,48,0,0,{mat:orange});
  addBox(g,23,5,27,0,33,0,0,{mat:orange});
  addBox(g,12,25,20,-16,42,0,0,{mat:orange});
  addBox(g,6,11,14,-23,47,0,0,{mat:dark});
  addSph(g,3.2,12,43,0,0,{mat:pMat(0x57c7ff,{emissive:0x2a9fd8,ei:2})});
  dyn.armL=limbPivot(g,8,24,8,2,51,15,0,{mat:skin}); dyn.armL.rotation.z=0.45;
  const armR=new THREE.Group(); armR.position.set(4,51,-15); g.add(armR);
  addBox(armR,25,8,8,10,0,0,0,{mat:skin});
  const hand=new THREE.Group(); hand.position.set(23,0,0); armR.add(hand);
  buildWeaponGroups(hand,dyn);
  addSph(g,12,10,61,0,0,{mat:white});
  const visor=addSph(g,9,16.5,61,0,0,{mat:pMat(0x123a5c,{emissive:0x0d3a5c,ei:0.8})}); visor.scale.set(0.72,0.85,0.95);
  addBox(g,9,4,16,8,72,0,0,{mat:orange});
  const hl=makeGlow(32,0xffe9b0,0.85); hl.position.set(23,61,0); g.add(hl); dyn.headGlow=hl;
  const spot=new THREE.SpotLight(0xffe9b0,0,640,0.47,0.55,0);
  spot.position.set(20,61,0); g.add(spot);
  const tgt=new THREE.Object3D(); tgt.position.set(270,-55,0); g.add(tgt); spot.target=tgt; dyn.spot=spot;
  dyn.cloak=addBox(g,4,37,26,-15,33,0,0,{mat:pMat(0x6b5a44)}); dyn.cloak.rotation.z=0.16;
  dyn.exo=new THREE.Group(); g.add(dyn.exo);
  addBox(dyn.exo,24,10,31,0,51,0,0,{mat:pMat(0xffd24d,{emissive:0x8a6414,ei:0.5})});
  addBox(dyn.exo,11,13,11,5,59,-16,0,{mat:pMat(0xffd24d)}); addBox(dyn.exo,11,13,11,5,59,16,0,{mat:pMat(0xffd24d)});
  dyn.exo.visible=false;
  dyn.stars=addSprite(g,iconTex('💫'),0,88,0,32); dyn.stars.visible=false;
  playerShadow=new THREE.Mesh(new THREE.CircleGeometry(21,20),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0.3,depthWrite:false}));
  playerShadow.rotation.x=-Math.PI/2; playerShadow.position.y=1.6; scene.add(playerShadow);
  droneGroup=buildDrone(); droneGroup.visible=false; scene.add(droneGroup);
  scene.add(g);
  return {g,dyn};
}
function syncPlayer(G,dt,t){
  if(!playerGroup){const rec=buildPlayer();playerGroup=rec.g;playerDyn=rec.dyn;}
  const p=G.player,dyn=playerDyn,g=playerGroup;
  g.visible=!p.dead;
  g.position.set(p.x,p.z,p.y);
  g.rotation.set(0,-p.angle,0);
  const speedMag=Math.hypot(p.vx,p.vy);
  dyn.phase=(dyn.phase||0)+dt*speedMag*0.06;
  const sw=p.moving?Math.sin(dyn.phase)*0.6:0;
  dyn.legL.rotation.z=sw; dyn.legR.rotation.z=-sw;
  dyn.armL.rotation.z=0.45+(p.moving?-sw*0.5:Math.sin(t*1.6)*0.07);
  for(const k in dyn.weaponGroups)dyn.weaponGroups[k].visible=(k===p.weapon);
  for(const mz of dyn.muzzles)mz.visible=p.muzzleT>0;
  dyn.cloak.visible=!!p.cloakOn;
  dyn.exo.visible=!!p.exo;
  dyn.stars.visible=p.stunT>0;
  const lampOn=p.flashlight&&p.energy>0&&!p.dead;
  dyn.headGlow.visible=lampOn;
  let spotI=0;
  if(lampOn){const tier=API.suitTier(p.suit);spotI=tier>=3?0.7:(tier===2&&Math.random()<0.13?0.45:2.9);}
  dyn.spot.intensity=spotI;
  const inv=p.invisT>0;
  if(inv!==dyn._invFx){
    dyn._invFx=inv;
    for(const m of playerMats){if(inv){m.transparent=true;m.opacity=0.35;}else{m.transparent=false;m.opacity=1;}m.needsUpdate=true;}
  }
  if(playerShadow){
    playerShadow.visible=!p.dead;
    playerShadow.position.set(p.x,1.6,p.y);
    const ss=clamp(1-p.z/340,0.35,1);
    playerShadow.scale.set(ss,ss,1);
    playerShadow.material.opacity=0.3*ss;
  }
  if(droneGroup){
    const show=!!(G.drone&&p.equipped.drone);
    droneGroup.visible=show&&!p.dead;
    if(show){
      droneGroup.position.set(G.drone.x,60+Math.sin(t*3)*5,G.drone.y);
      droneGroup.rotation.y=-p.angle;
      droneGroup.userData.dyn.rotors.forEach((r,i)=>{r.rotation.y+=dt*(i?-20:20);});
    }
  }
}

/* ---------- Снаряды, дроп, частицы ---------- */
const projMap=new Map();
function buildProjMesh(pr){
  const g=new THREE.Group();
  if(pr.type==='gravgun'){
    const s=addSph(g,9,0,0,0,0xb07bff,{emissive:0x5a2a9c,ei:1.8}); s.castShadow=false;
    const gl=makeGlow(48,0xb07bff,0.75); g.add(gl); g.userData.glow=gl;
  }else{
    const len=pr.type==='revolver'?36:27;
    const m=addBox(g,len,3.2,3.2,0,0,0,pr.type==='revolver'?0xffd24d:0xffe27a,{emissive:0xaa7714,ei:1.3});
    m.castShadow=false;
    const gl=makeGlow(pr.type==='revolver'?27:18,0xffe27a,0.8); gl.position.x=len/2; g.add(gl);
  }
  scene.add(g); return g;
}
function syncProjectiles(G,t){
  const seen=new Set();
  for(const pr of G.projs){
    seen.add(pr);
    let g=projMap.get(pr);
    if(!g){g=buildProjMesh(pr);projMap.set(pr,g);}
    g.position.set(pr.x,44,pr.y);
    g.rotation.set(0,-Math.atan2(pr.vy,pr.vx),0);
    if(g.userData.glow){const s=42+Math.sin(t*22+pr.x)*8;g.userData.glow.scale.set(s,s,1);}
  }
  for(const [pr,g] of [...projMap.entries()])if(!seen.has(pr)){scene.remove(g);projMap.delete(pr);}
}
const dropMap=new Map();
function syncDrops(G,t){
  const seen=new Set();
  for(const d of G.drops){
    seen.add(d);
    let g=dropMap.get(d);
    if(!g){
      g=new THREE.Group();
      const col=parseInt(API.nodeColor(d.id).slice(1),16);
      const disc=addCyl(g,10,12,5,0,4,0,col,{emissive:col,ei:0.35},16); disc.castShadow=false;
      addSprite(g,iconTex(API.getDef(d.id).icon),0,24,0,25);
      scene.add(g); dropMap.set(d,g);
    }
    g.position.set(d.x,2+Math.sin(d.bob)*2.5,d.y);
    g.rotation.y=t*2+d.bob;
    g.visible=!(d.t>30&&Math.sin(t*14)>0);
  }
  for(const [d,g] of [...dropMap.entries()])if(!seen.has(d)){scene.remove(g);dropMap.delete(d);}
}
let points=null,pointsGeo=null; const particleColorCache=new Map();
function syncParticles(G){
  if(!points){
    pointsGeo=new THREE.BufferGeometry();
    pointsGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(700*3),3));
    pointsGeo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(700*3),3));
    const m=new THREE.PointsMaterial({size:7,map:glowTex,transparent:true,depthWrite:false,vertexColors:true,opacity:0.95,sizeAttenuation:true});
    points=new THREE.Points(pointsGeo,m); points.frustumCulled=false; scene.add(points);
  }
  const pos=pointsGeo.attributes.position.array, col=pointsGeo.attributes.color.array;
  let n=0;
  for(const pt of G.parts){
    if(n>=700)break;
    let c=particleColorCache.get(pt.color);
    if(!c){c=new THREE.Color(pt.color);particleColorCache.set(pt.color,c);}
    pos[n*3]=pt.x; pos[n*3+1]=16+(n%3)*6; pos[n*3+2]=pt.y;
    col[n*3]=c.r; col[n*3+1]=c.g; col[n*3+2]=c.b;
    n++;
  }
  pointsGeo.setDrawRange(0,n);
  pointsGeo.attributes.position.needsUpdate=true;
  pointsGeo.attributes.color.needsUpdate=true;
}

/* ---------- Статичные объекты мира ---------- */
const obelisks={};
function buildObelisk(key,x,z,hex,label){
  const g=new THREE.Group(); g.position.set(x,0,z);
  addBox(g,58,16,58,0,8,0,0x4c5260);
  addBox(g,44,12,44,0,21,0,0x666e7d);
  const cm=dynMat(0x5a6474,0x000000,0.1);
  const cr=addCone(g,20,100,0,74,0,0,{mat:cm},4); cr.rotation.y=Math.PI/4;
  const beam=addCyl(g,4,10,430,0,245,0,hex,{transparent:true,opacity:0.3,side:THREE.DoubleSide},12);
  beam.castShadow=false; beam.visible=false;
  const glow=makeGlow(155,hex,0.5); glow.position.y=74; glow.visible=false; g.add(glow);
  const lab=makeLabel(label,16,'#eaf2ff'); lab.position.y=152; g.add(lab);
  scene.add(g);
  obelisks[key]={g,mat:cm,beam,glow,label:lab,colorHex:hex};
}
function syncObelisks(G,t){
  for(const k in obelisks){
    const o=obelisks[k], on=!!G.obelisk[k];
    o.beam.visible=on; o.glow.visible=on;
    if(on){
      o.mat.color.setHex(o.colorHex); o.mat.emissive.setHex(o.colorHex);
      o.mat.emissiveIntensity=1.5+Math.sin(t*3)*0.45;
      o.beam.material.opacity=0.24+Math.sin(t*3)*0.07;
    }else{
      o.mat.color.setHex(0x5a6474); o.mat.emissive.setHex(0x000000); o.mat.emissiveIntensity=0.1;
    }
    const pos=obelisks[k].g.position;
    o.label.visible=Math.hypot(pos.x-G.player.x,pos.z-G.player.y)<800;
  }
}
let transGroup=null,transDyn={};
function buildTransmitter(){
  const g=new THREE.Group(); g.position.set(820,0,620);
  addCyl(g,62,68,10,0,5,0,0x3d4452,{},24);
  addBox(g,88,22,52,0,20,0,0x556072);
  addBox(g,60,14,36,0,37,0,0x39415a);
  addCyl(g,4,5,80,0,74,0,0x9aa5b8,{},10);
  const dishG=new THREE.Group(); dishG.position.set(0,114,0); g.add(dishG);
  const dish=new THREE.Mesh(new THREE.SphereGeometry(36,22,12,0,Math.PI*2,0,0.95),
    new THREE.MeshLambertMaterial({color:0xc7d2e4,side:THREE.DoubleSide,emissive:0x2a3a4d,emissiveIntensity:0.4}));
  dish.rotation.x=Math.PI*0.78; dish.castShadow=true; dishG.add(dish);
  const arm=addCyl(dishG,2,2,32,0,8,17,0x9aa5b8,{},8); arm.rotation.x=0.9;
  const blinkMat=dynMat(0xff5c5c,0xff2222,1.6); addSph(dishG,5,0,15,27,0,{mat:blinkMat});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(76,2.6,8,48),new THREE.MeshBasicMaterial({color:0xff5c5c,transparent:true,opacity:0.7,depthWrite:false}));
  ring.rotation.x=Math.PI/2; ring.position.y=4; ring.visible=false; g.add(ring);
  const bar=makeBar(135,10,0x4dff7a); bar.position.set(0,158,0); bar.visible=false; g.add(bar);
  const lab=makeLabel('📡 ПЕРЕДАТЧИК «ОРИОН»',17,'#b8ffd0'); lab.position.set(0,182,0); g.add(lab);
  scene.add(g); transGroup=g;
  transDyn={dishG,blinkMat,ring,bar,lab};
}
function syncTransmitter(G,t){
  const tr=G.transmitter; if(!transGroup)return;
  transGroup.position.set(tr.x,0,tr.y);
  transDyn.dishG.rotation.y=Math.sin(t*0.6)*0.7;
  const built=tr.built;
  transDyn.blinkMat.color.setHex(built?0x4dff7a:0xff5c5c);
  transDyn.blinkMat.emissive.setHex(built?0x1d8c3a:0xaa1111);
  transDyn.blinkMat.emissiveIntensity=built?(Math.sin(t*5)>0?2:0.5):1.4;
  transDyn.ring.visible=tr.defending;
  if(tr.defending){
    const fr=(t*0.7)%1;
    transDyn.ring.scale.setScalar(1+fr*0.9);
    transDyn.ring.material.opacity=0.7*(1-fr);
  }
  transDyn.bar.visible=built&&(tr.hp<1000||tr.defending);
  if(transDyn.bar.visible){setBar(transDyn.bar,tr.hp/1000,tr.hp>400?0x4dff7a:0xff5c5c);transDyn.bar.quaternion.copy(camera.quaternion);}
  transDyn.lab.visible=Math.hypot(tr.x-G.player.x,tr.y-G.player.y)<800;
}
let portalGroup=null,portalDyn={orbiters:[],rings:[]};
function buildPortal(){
  const g=new THREE.Group();
  const ringG=new THREE.Group(); ringG.position.y=44; g.add(ringG);
  const cols=[0xb07bff,0x57c7ff,0xe08aff];
  for(let i=0;i<3;i++){
    const r=new THREE.Mesh(new THREE.TorusGeometry(36-i*7,3.4-i*0.6,10,36),
      new THREE.MeshBasicMaterial({color:cols[i],transparent:true,opacity:0.85-i*0.18,depthWrite:false}));
    r.rotation.x=i*0.5; ringG.add(r); portalDyn.rings.push(r);
  }
  const inner=new THREE.Mesh(new THREE.CircleGeometry(29,28),
    new THREE.MeshBasicMaterial({color:0x8b5cff,transparent:true,opacity:0.4,side:THREE.DoubleSide,depthWrite:false}));
  ringG.add(inner);
  for(let i=0;i<5;i++){
    const s=new THREE.Mesh(GSPH(4),new THREE.MeshBasicMaterial({color:0xe9d5ff}));
    ringG.add(s); portalDyn.orbiters.push(s);
  }
  const gl=makeGlow(150,0xb07bff,0.55); gl.position.y=44; g.add(gl);
  const lab=makeLabel('🌀 АНОМАЛИЯ',17,'#e9d5ff'); lab.position.y=106; g.add(lab);
  g.visible=false; scene.add(g); portalGroup=g; portalDyn.ringG=ringG; portalDyn.lab=lab;
}
function syncPortal(G,t){
  if(!portalGroup)return;
  portalGroup.visible=!!G.portal;
  if(!G.portal)return;
  portalGroup.position.set(G.portal.x,0,G.portal.y);
  portalDyn.ringG.rotation.z=t*1.3;
  portalDyn.rings.forEach((r,i)=>{r.rotation.y=t*(0.7+i*0.35);r.rotation.x=Math.sin(t*0.8+i)*0.5;});
  portalDyn.orbiters.forEach((s,i)=>{
    const a=t*2.1+i*1.256;
    s.position.set(Math.cos(a)*36,Math.sin(a)*36,0);
  });
}
let traderGroup=null;
function buildTrader(){
  const g=new THREE.Group();
  addCyl(g,17,19,72,0,48,0,0xc7d2e4,{},18);
  addCone(g,17,36,0,102,0,0xe07f13,{},18);
  addSph(g,8,0,62,15,0x57c7ff,{emissive:0x1d6a9c,ei:1});
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3;
    const fin=addBox(g,5,30,20,Math.cos(a)*20,20,Math.sin(a)*20,0xe07f13);
    fin.rotation.y=-a+Math.PI/2; fin.rotation.x=0.25;
  }
  const lab=makeLabel('🚀 ТОРГОВЕЦ',16,'#ffe9a8'); lab.position.y=140; g.add(lab);
  g.visible=false; scene.add(g); traderGroup=g; traderGroup.userData.lab=lab;
}
function syncTrader(G){
  if(!traderGroup)return;
  traderGroup.visible=!!G.trader;
  if(!G.trader)return;
  traderGroup.position.set(G.trader.x,0,G.trader.y);
  traderGroup.userData.lab.visible=Math.hypot(G.trader.x-G.player.x,G.trader.y-G.player.y)<800;
}
let rescueGroup=null,rescueEngines=[];
function buildRescue(){
  const g=new THREE.Group();
  const hull=addCyl(g,15,15,92,0,0,0,0xdfe8ff,{},16); hull.rotation.z=Math.PI/2;
  const nose=addCone(g,15,36,62,0,0,0xe07f13,{},16); nose.rotation.z=-Math.PI/2;
  const cock=addSph(g,10,26,9,0,0x57c7ff,{emissive:0x1d6a9c,ei:1.1}); cock.scale.set(1.3,0.75,1.1);
  addBox(g,28,3,80,-16,-1,0,0xb8c4d8);
  addBox(g,10,3,14,-16,-1,42,0,0xe07f13); addBox(g,10,3,14,-16,-1,-42,0,0xe07f13);
  addBox(g,20,24,3,-42,12,0,0xe07f13);
  for(const s of [-1,1]){
    const e=makeGlow(34,0xff9c42,0.9); e.position.set(-52,0,s*9); g.add(e); rescueEngines.push(e);
  }
  const beam=addCyl(g,3,26,220,40,-120,0,0xffe9b0,{transparent:true,opacity:0.13,side:THREE.DoubleSide,depthWrite:false},14);
  beam.castShadow=false; beam.receiveShadow=false;
  g.visible=false; scene.add(g); rescueGroup=g;
}
function syncRescue(G,t){
  if(!rescueGroup)return;
  const show=G.questStage===8&&!G.endless;
  rescueGroup.visible=show;
  if(!show)return;
  const tr=G.transmitter;
  const fr=clamp(G.winT/24,0,1), e=1-Math.pow(1-fr,2);
  const x=lerp(tr.x-1100,tr.x+150,e), z=lerp(tr.y-520,tr.y-190,e), y=lerp(350,165,e)+Math.sin(t*2)*4;
  rescueGroup.position.set(x,y,z);
  rescueGroup.rotation.set(0,-Math.atan2(330,1250),0.06);
  rescueEngines.forEach((en,i)=>{const s=30+Math.sin(t*26+i*2)*9;en.scale.set(s,s,1);});
}
let beaconGroup=null,beaconDyn={};
function buildBeacon(){
  const g=new THREE.Group();
  const beam=addCyl(g,4.5,9,430,0,215,0,0xffd24d,{transparent:true,opacity:0.3,side:THREE.DoubleSide,depthWrite:false},12);
  beam.castShadow=false; beam.receiveShadow=false;
  const arrow=addCone(g,16,36,0,112,0,0xffd24d,{emissive:0xaa7714,ei:1.2},4); arrow.rotation.x=Math.PI;
  const ring=new THREE.Mesh(new THREE.TorusGeometry(30,2.6,8,40),new THREE.MeshBasicMaterial({color:0xffd24d,transparent:true,opacity:0.85,depthWrite:false}));
  ring.rotation.x=Math.PI/2; ring.position.y=4; g.add(ring);
  const gl=makeGlow(74,0xffd24d,0.55); gl.position.y=112; g.add(gl);
  const lab=makeLabel('🎯 ЦЕЛЬ',16,'#ffe9a8'); lab.position.y=152; g.add(lab);
  g.visible=false; scene.add(g); beaconGroup=g;
  beaconDyn={beam,arrow,ring,lab};
}
function syncBeacon(G,t){
  if(!beaconGroup)return;
  const tgt=G.started&&!G.player.dead?API.questTarget():null;
  beaconGroup.visible=!!tgt;
  if(!tgt)return;
  beaconGroup.position.set(tgt.x,0,tgt.y);
  beaconDyn.arrow.position.y=106+Math.sin(t*3)*10;
  beaconDyn.arrow.rotation.y=t*2.2;
  const fr=(t*0.8)%1;
  beaconDyn.ring.scale.setScalar(1+fr*0.8);
  beaconDyn.ring.material.opacity=0.85*(1-fr);
  beaconDyn.lab.visible=Math.hypot(tgt.x-G.player.x,tgt.y-G.player.y)<850;
}
const artifactMap=new Map();
let artifactMatShared=null;
function syncArtifacts(G,t){
  if(!artifactMatShared)artifactMatShared=mat(0xffd24d,{emissive:0xaa7714,ei:1.5});
  const seen=new Set();
  for(const a of (G.artifactSpots||[])){
    seen.add(a.id);
    let g=artifactMap.get(a.id);
    if(!g){
      g=new THREE.Group();
      const gem=addMesh(g,GOCT(13),artifactMatShared,0,30,0); g.userData.gem=gem;
      const beam=addCyl(g,2.5,5,240,0,130,0,0xffd24d,{transparent:true,opacity:0.4,side:THREE.DoubleSide,depthWrite:false},10);
      beam.castShadow=false;
      const gl=makeGlow(72,0xffd24d,0.6); gl.position.y=30; g.add(gl);
      const lab=makeLabel('✨ АРТЕФАКТ',14,'#ffe9a8'); lab.position.y=68; g.add(lab);
      scene.add(g); artifactMap.set(a.id,g);
    }
    g.position.set(a.x,Math.sin(t*2.4+a.x)*5,a.y);
    g.userData.gem.rotation.y=t*2.1;
    g.userData.gem.position.y=30+Math.sin(t*2.4+a.x)*6;
  }
  for(const [id,g] of [...artifactMap.entries()])if(!seen.has(id)){scene.remove(g);artifactMap.delete(id);}
}
const meteorMap=new Map();
function syncMeteors(G,t){
  const list=G.meteors||[];
  const seen=new Set();
  for(const mt of list){
    seen.add(mt);
    let rec=meteorMap.get(mt);
    if(!rec){
      const g=new THREE.Group();
      const core=addSph(g,11,0,0,0,0xff9c42,{emissive:0xdd6614,ei:2}); core.castShadow=false;
      const gl=makeGlow(66,0xff9c42,0.85); g.add(gl);
      const ring=new THREE.Mesh(new THREE.TorusGeometry(28,2.6,8,36),new THREE.MeshBasicMaterial({color:0xff5c5c,transparent:true,opacity:0.85,depthWrite:false}));
      ring.rotation.x=Math.PI/2;
      scene.add(g); scene.add(ring);
      rec={g,ring}; meteorMap.set(mt,rec);
    }
    const fx=lerp(mt.sx,mt.tx,mt.t), fy=lerp(mt.sy,mt.ty,mt.t*mt.t);
    const wy=320*(1-mt.t)+16;
    rec.g.position.set(fx,wy,fy);
    rec.g.rotation.y=t*7;
    rec.ring.position.set(mt.tx,5,mt.ty);
    const s=1+Math.sin(t*10)*0.12; rec.ring.scale.setScalar(s);
  }
  for(const [mt,rec] of [...meteorMap.entries()])if(!seen.has(mt)){scene.remove(rec.g);scene.remove(rec.ring);meteorMap.delete(mt);}
}
const noiseRings=[];
function buildNoiseRings(){
  for(let i=0;i<3;i++){
    const m=new THREE.Mesh(new THREE.TorusGeometry(1,0.035,8,44),
      new THREE.MeshBasicMaterial({color:0x57c8ff,transparent:true,opacity:0.6,depthWrite:false}));
    m.rotation.x=Math.PI/2; m.visible=false; scene.add(m); noiseRings.push(m);
  }
}
function syncNoise(G,t){
  const np=G.noisePoint;
  noiseRings.forEach((m,i)=>{
    m.visible=!!np;
    if(!np)return;
    m.position.set(np.x,5,np.y);
    const r=22+((t*75+i*40)%135);
    m.scale.set(r,r,r);
    m.material.opacity=0.75*clamp(1-r/150,0,1);
    m.material.color.setHex(np.kind==='flare'?0xffd24d:0x57c8ff);
  });
}
function syncMisc(G,t,dt){
  syncObelisks(G,t); syncTransmitter(G,t); syncPortal(G,t); syncTrader(G);
  syncRescue(G,t); syncBeacon(G,t); syncArtifacts(G,t); syncMeteors(G,t); syncNoise(G,t);
}

/* ---------- Подсказки строительства, выделение, гермозона ---------- */
const previewGroup=new THREE.Group();
const previewMat=new THREE.MeshBasicMaterial({color:0x4dff7a,transparent:true,opacity:0.3,depthWrite:false});
const previewMesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),previewMat); previewMesh.position.y=0.5; previewMesh.castShadow=false;
const previewEdgeMat=new THREE.LineBasicMaterial({color:0x4dff7a});
const previewEdges=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),previewEdgeMat); previewEdges.position.y=0.5;
previewGroup.add(previewMesh); previewGroup.add(previewEdges); previewGroup.visible=false; scene.add(previewGroup);
const hubRingMap=new Map();
function circleLine(radius){
  const pts=[];
  for(let i=0;i<=72;i++){const a=i/72*Math.PI*2;pts.push(new THREE.Vector3(Math.cos(a)*radius,0,Math.sin(a)*radius));}
  const geo=new THREE.BufferGeometry().setFromPoints(pts);
  return new THREE.LineLoop(geo,new THREE.LineBasicMaterial({color:0x4dff7a,transparent:true,opacity:0.4}));
}
function makeOutline(color){
  const g=new THREE.Group();
  const mm=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.12,depthWrite:false}));
  mm.position.y=0.5; mm.castShadow=false;
  const em=new THREE.LineBasicMaterial({color});
  const ee=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),em); ee.position.y=0.5;
  g.add(mm); g.add(ee); g.visible=false; scene.add(g);
  g.userData={mmMat:mm.material,emMat:em};
  return g;
}
const demoOutline=makeOutline(0xff5c5c), selOutline=makeOutline(0xffd24d);
function updateOutline(o,b,color){
  if(!b){o.visible=false;return null;}
  o.visible=true;
  const hh=buildingHeight(b);
  o.position.set(b.x,2,b.y);
  o.scale.set(b.w+7,hh+9,b.h+7);
  o.userData.mmMat.color.setHex(color); o.userData.emMat.color.setHex(color);
  return hh;
}
function syncPlacement(G){
  const sel=API.getBuildSel();
  previewGroup.visible=!!sel;
  if(sel){
    const mouse=API.getMouse();
    const pl=API.placementAt(mouse.wx,mouse.wy);
    if(pl){
      const hh=buildingHeight({type:sel});
      previewGroup.position.set(pl.x,2,pl.y);
      previewGroup.scale.set(pl.w,hh,pl.h);
      previewMat.color.setHex(pl.ok?0x4dff7a:0xff5c5c);
      previewEdgeMat.color.setHex(pl.ok?0x4dff7a:0xff5c5c);
      const needsPower=pl.def.e>0||pl.def.gen||pl.def.prod;
      for(const [uid,o] of [...hubRingMap.entries()]){
        if(!G.buildings.some(h=>h.uid===uid)){scene.remove(o);hubRingMap.delete(uid);}
      }
      if(needsPower){
        const hubs=G.buildings.filter(h=>h.type==='lander'||h.type==='distrib');
        const anyNear=hubs.some(h=>Math.hypot(h.x-pl.x,h.y-pl.y)<850);
        for(const hb of hubs){
          let o=hubRingMap.get(hb.uid);
          if(!o){o=circleLine(850);hubRingMap.set(hb.uid,o);scene.add(o);}
          o.position.set(hb.x,3.5,hb.y);
          o.material.color.setHex(anyNear?0x4dff7a:0xff5c5c);
          o.visible=true;
        }
        for(const [uid,o] of hubRingMap.entries())if(!hubs.some(h=>h.uid===uid))o.visible=false;
      }else{
        for(const o of hubRingMap.values())o.visible=false;
      }
    }
  }else{
    for(const o of hubRingMap.values())o.visible=false;
  }
  const mouse=API.getMouse();
  updateOutline(demoOutline,API.getDemolishMode()?API.buildingAt(mouse.wx,mouse.wy):null,0xff5c5c);
  const selB=API.getSelectedBuilding();
  updateOutline(selOutline,selB&&G.buildings.includes(selB)?selB:null,0xffd24d);
}
const hermGeo=new THREE.PlaneGeometry(38,38); hermGeo.rotateX(-Math.PI/2);
const hermMesh=new THREE.InstancedMesh(hermGeo,new THREE.MeshBasicMaterial({color:0x57c7ff,transparent:true,opacity:0.16,depthWrite:false}),2400);
hermMesh.count=0; hermMesh.visible=false; hermMesh.renderOrder=2; scene.add(hermMesh);
let hermKey='';
function syncHerm(G){
  hermMesh.visible=!!G.herm.inside;
  if(!G.herm.inside){hermKey='';return;}
  const cells=G.hermCells||new Set();
  const key=cells.size+'|'+Math.floor(G.time);
  if(key===hermKey&&hermMesh.count>0)return;
  hermKey=key;
  const dummy=new THREE.Object3D(); let i=0;
  for(const k of cells){
    if(i>=2400)break;
    const parts=k.split(','); const gx=+parts[0], gy=+parts[1];
    dummy.position.set(gx*40+20,5,gy*40+20); dummy.updateMatrix();
    hermMesh.setMatrixAt(i++,dummy.matrix);
  }
  hermMesh.count=i; hermMesh.instanceMatrix.needsUpdate=true;
}

/* ---------- Свет и атмосфера ---------- */
const canopyLiveMat=treeCanopyMat();
const dayBg=new THREE.Color(0x1a2c48), nightBg=new THREE.Color(0x040814);
const dayFog=new THREE.Color(0x7d8ea3), nightFog=new THREE.Color(0x0a1322);
const sunDayCol=new THREE.Color(0xfff0d4), sunNightCol=new THREE.Color(0x8fb4ff);
function syncLighting(G,t){
  const nf=API.nightFactor(), sf=API.sunFactor(), h=API.hourOfDay();
  const az=(h-6)/14*Math.PI;
  const elev=Math.max(0.1,Math.sin(az))*0.85+0.2;
  const nightSun=nf>0.65;
  if(nightSun){
    sun.position.set(smoothTarget.x-420,smoothTarget.y+950,smoothTarget.z-520);
  }else{
    sun.position.set(smoothTarget.x+Math.cos(az)*1000,smoothTarget.y+elev*850,smoothTarget.z+420);
  }
  sun.target.position.copy(smoothTarget);
  sun.target.updateMatrixWorld();
  sun.intensity=nightSun?0.32:(0.55+2.1*sf);
  sun.color.lerpColors(sunDayCol,sunNightCol,nf);
  hemi.intensity=0.16+0.52*sf*(1-nf*0.55);
  amb.intensity=0.1+0.08*(1-nf);
  scene.background.lerpColors(dayBg,nightBg,clamp(nf*1.15,0,1));
  scene.fog.color.lerpColors(dayFog,nightFog,nf);
  scene.fog.near=lerp(1150,520,nf);
  scene.fog.far=lerp(3900,2050,nf);
  if(starsMat)starsMat.opacity=0.22+0.72*nf;
  if(scene.userData.stars)scene.userData.stars.position.copy(camera.position);
  if(earthMesh)earthMesh.rotation.y+=0.00016;
  crystalGlowMat.emissiveIntensity=0.55+nf*1.5;
  thermalGlowMat.emissiveIntensity=1.0+Math.sin(t*5)*0.25+nf*0.4;
  canopyLiveMat.emissiveIntensity=0.35+nf*1.35;
  lampGlowMat.opacity=0.2+0.62*nf;
  if(waterTex){waterTex.offset.x=t*0.008;waterTex.offset.y=Math.sin(t*0.3)*0.012;}
  const gm=glowSpriteMats.get(0x57c7ff+'|0.4');
  if(gm)gm.opacity=0.16+0.46*nf;
  const tm=glowSpriteMats.get(0xff9c42+'|0.45');
  if(tm)tm.opacity=0.4+nf*0.25;
}

/* ---------- Камера 3D ---------- */
const camState={yaw:0,dist:800,mode:0,keys:new Set(),dragging:false,lastX:0,lastY:0};
const smoothTarget=new THREE.Vector3(760,0,1550);
let camInit=false;
const _desired=new THREE.Vector3();
const CAM_MODE_NAMES=['🌐 Орбитальная камера','🚀 Камера преследования','🛰️ Вид сверху'];
function placeCamera(){
  const G=API.getG(),p=G.player;
  const pitch=camState.mode===2?1.42:(camState.mode===1?0.33:0.92);
  const dist=camState.mode===2?1000:(camState.mode===1?345:camState.dist);
  const cp=Math.cos(pitch),sp=Math.sin(pitch);
  camera.position.set(
    smoothTarget.x+Math.sin(camState.yaw)*cp*dist,
    smoothTarget.y+sp*dist,
    smoothTarget.z+Math.cos(camState.yaw)*cp*dist);
  if(G.shake>0){
    camera.position.x+=(Math.random()*2-1)*G.shake;
    camera.position.y+=(Math.random()*2-1)*G.shake*0.6;
    camera.position.z+=(Math.random()*2-1)*G.shake;
  }
  camera.lookAt(smoothTarget.x,6+p.z*0.22,smoothTarget.z);
}
function updateCamera(dt,t){
  const G=API.getG(),p=G.player;
  if(!G||!G.started){
    const a=t*0.06;
    smoothTarget.set(760,0,1520);
    camera.position.set(760+Math.sin(a)*640,580,1520+Math.cos(a)*640);
    camera.lookAt(760,0,1520);
    return;
  }
  _desired.set(p.x,p.z*0.3,p.y);
  if(!camInit||_desired.distanceTo(smoothTarget)>1500){smoothTarget.copy(_desired);camInit=true;}
  else smoothTarget.lerp(_desired,1-Math.exp(-7*Math.max(dt,0.001)));
  if(camState.keys.has('KeyZ'))camState.yaw+=1.9*dt;
  if(camState.keys.has('KeyX'))camState.yaw-=1.9*dt;
  if(camState.keys.has('Equal')||camState.keys.has('NumpadAdd'))camState.dist=clamp(camState.dist*Math.exp(-1.6*dt),380,1500);
  if(camState.keys.has('Minus')||camState.keys.has('NumpadSubtract'))camState.dist=clamp(camState.dist*Math.exp(1.6*dt),380,1500);
  if(camState.mode===1){
    const sp=Math.hypot(p.vx,p.vy);
    if(sp>25){
      const des=Math.atan2(-p.vx,-p.vy);
      camState.yaw=lerpAngle(camState.yaw,des,1-Math.exp(-2.6*dt));
    }
  }
  placeCamera();
}
const _ndc=new THREE.Vector2(), _hit=new THREE.Vector3();
function raycastGround(mouse){
  const G=API.getG(); if(!G)return false;
  updateCamera(0.016,performance.now()/1000);
  _ndc.set((mouse.sx/innerWidth)*2-1,-(mouse.sy/innerHeight)*2+1);
  raycaster.setFromCamera(_ndc,camera);
  const hit=raycaster.ray.intersectPlane(groundPlane,_hit);
  if(hit){mouse.wx=_hit.x;mouse.wy=_hit.z;return true;}
  return false;
}
window.addEventListener('keydown',e=>{
  camState.keys.add(e.code);
  if(e.repeat)return;
  if(e.code==='KeyU'){
    camState.mode=(camState.mode+1)%3;
    if(API.toast)API.toast('📷 '+CAM_MODE_NAMES[camState.mode]+' · [U] дальше · [Z/X] поворот · [+/−] зум');
  }
});
window.addEventListener('keyup',e=>camState.keys.delete(e.code));
window.addEventListener('mousedown',e=>{
  if(e.button===2||e.button===1){camState.dragging=true;camState.lastX=e.clientX;camState.lastY=e.clientY;}
});
window.addEventListener('mousemove',e=>{
  if(camState.dragging){
    camState.yaw+=(e.clientX-camState.lastX)*0.005;
    camState.lastX=e.clientX; camState.lastY=e.clientY;
  }
});
window.addEventListener('mouseup',e=>{if(e.button===2||e.button===1)camState.dragging=false;});
window.addEventListener('contextmenu',e=>e.preventDefault());
window.addEventListener('wheel',e=>{
  const G=API.getG();
  if(e.shiftKey&&G&&G.started){
    e.preventDefault();
    camState.dist=clamp(camState.dist*(e.deltaY>0?1.12:0.9),380,1500);
  }
},{passive:false});

/* ---------- 2D оверлей: прицел, цифры урона, эффекты визора ---------- */
const _projV=new THREE.Vector3();
const CRACKS=[
  [[0.05,0.04],[0.11,0.09],[0.16,0.07]],
  [[0.12,0.02],[0.15,0.08],[0.21,0.10]],
  [[0.03,0.12],[0.08,0.17],[0.13,0.16]],
  [[0.20,0.04],[0.24,0.11]],
  [[0.07,0.20],[0.12,0.24],[0.18,0.22]],
  [[0.30,0.03],[0.33,0.09]],
  [[0.25,0.15],[0.30,0.20]],
  [[0.04,0.30],[0.09,0.35]],
];
function drawOverlay(G,t){
  const W=innerWidth,H=innerHeight;
  const dpr=ov.width/Math.max(1,W);
  octx.setTransform(dpr,0,0,dpr,0,0);
  octx.clearRect(0,0,W,H);
  if(!G.started)return;
  const p=G.player;
  octx.font='bold 15px sans-serif'; octx.textAlign='center';
  for(const f of G.floats){
    _projV.set(f.x,66,f.y).project(camera);
    if(_projV.z>1||_projV.z<-1)continue;
    const sx=(_projV.x*0.5+0.5)*W, sy=(-_projV.y*0.5+0.5)*H;
    if(sx<-80||sx>W+80||sy<-40||sy>H+40)continue;
    octx.globalAlpha=clamp(1-f.t/1.4,0,1);
    octx.strokeStyle='rgba(0,0,0,0.85)'; octx.lineWidth=4;
    octx.strokeText(f.text,sx,sy);
    octx.fillStyle=f.color; octx.fillText(f.text,sx,sy);
  }
  octx.globalAlpha=1;
  const tier=API.suitTier(p.suit);
  if(tier>=1&&!p.dead){
    octx.strokeStyle=tier===2?'rgba(255,255,255,0.5)':'rgba(255,255,255,0.3)';
    octx.lineWidth=1.4;
    const n=tier===2?CRACKS.length:5;
    for(let i=0;i<n;i++){
      const cr=CRACKS[i];
      octx.beginPath();
      octx.moveTo(cr[0][0]*W,cr[0][1]*H);
      for(let j=1;j<cr.length;j++)octx.lineTo(cr[j][0]*W,cr[j][1]*H);
      octx.stroke();
    }
  }
  if(p.cold){
    octx.fillStyle='rgba(220,245,255,0.12)';
    octx.beginPath();octx.moveTo(0,0);octx.lineTo(W*0.2,0);octx.lineTo(0,H*0.18);octx.closePath();octx.fill();
    octx.beginPath();octx.moveTo(W,0);octx.lineTo(W*0.8,0);octx.lineTo(W,H*0.18);octx.closePath();octx.fill();
    octx.beginPath();octx.moveTo(0,H);octx.lineTo(W*0.2,H);octx.lineTo(0,H*0.82);octx.closePath();octx.fill();
    octx.beginPath();octx.moveTo(W,H);octx.lineTo(W*0.8,H);octx.lineTo(W,H*0.82);octx.closePath();octx.fill();
  }
  if(!p.dead&&(p.suit<=0||p.hp<p.maxHp*0.22)){
    octx.strokeStyle='rgba(255,40,40,'+(0.32+Math.sin(t*6)*0.18)+')';
    octx.lineWidth=10; octx.strokeRect(5,5,W-10,H-10);
  }
  if(!G.paused&&!p.dead&&!API.getBuildSel()&&!API.anyPanelOpen()){
    const mouse=API.getMouse();
    const mx=mouse.sx,my=mouse.sy;
    octx.strokeStyle='#57c7ff'; octx.lineWidth=1.8;
    octx.beginPath(); octx.arc(mx,my,11,0,7); octx.stroke();
    octx.beginPath();
    octx.moveTo(mx-17,my);octx.lineTo(mx-6,my);octx.moveTo(mx+6,my);octx.lineTo(mx+17,my);
    octx.moveTo(mx,my-17);octx.lineTo(mx,my-6);octx.moveTo(mx,my+6);octx.lineTo(mx,my+17);
    octx.stroke();
    octx.fillStyle='#57c7ff'; octx.beginPath(); octx.arc(mx,my,1.8,0,7); octx.fill();
  }
}

/* ---------- Главный drawn-цикл рендерера ---------- */
let lastT=performance.now();
function draw(){
  const now=performance.now();
  let dt=(now-lastT)/1000; lastT=now;
  if(dt>0.05)dt=0.05; if(dt<0)dt=0;
  const t=now/1000;
  const G=API.getG(); if(!G)return;
  updateCamera(dt,t);
  syncNodes(G);
  syncBuildings(G,dt,t);
  syncMobs(G,dt,t);
  syncPlayer(G,dt,t);
  syncProjectiles(G,t);
  syncDrops(G,t);
  syncParticles(G);
  syncMisc(G,t,dt);
  syncPlacement(G);
  syncHerm(G);
  syncLighting(G,t);
  renderer.render(scene,camera);
  drawOverlay(G,t);
}

/* ---------- Инициализация мира ---------- */
buildGround();
buildSky();
buildDecor(API.getG()&&API.getG().decor);
buildObelisk('red',1020,1240,0xff5c5c,'🔴 КРАСНЫЙ ОБЕЛИСК');
buildObelisk('blue',3450,2150,0x57c7ff,'🔵 СИНИЙ ОБЕЛИСК');
buildObelisk('green',3050,640,0x6dff7a,'🟢 ЗЕЛЁНЫЙ ОБЕЛИСК');
buildTransmitter();
buildPortal();
buildTrader();
buildRescue();
buildBeacon();
buildNoiseRings();
API.renderer={draw,raycastGround,getYaw:()=>camState.yaw};
})();
