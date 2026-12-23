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
// среда для отражений: градиентное equirect-небо на canvas
(function(){
  const et=canvasTex(512,256,(g,w,h)=>{
    const gr=g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0,'#0a1a33'); gr.addColorStop(0.45,'#28436b'); gr.addColorStop(0.55,'#829dbd');
    gr.addColorStop(0.63,'#3c4450'); gr.addColorStop(1,'#14161a');
    g.fillStyle=gr; g.fillRect(0,0,w,h);
    const sg=g.createRadialGradient(w*0.7,h*0.3,2,w*0.7,h*0.3,95);
    sg.addColorStop(0,'rgba(255,244,214,1)'); sg.addColorStop(0.25,'rgba(255,224,160,0.5)'); sg.addColorStop(1,'rgba(255,224,160,0)');
    g.fillStyle=sg; g.fillRect(0,0,w,h);
    g.fillStyle='rgba(255,255,255,0.8)';
    for(let k=0;k<140;k++)g.fillRect(Math.random()*w,Math.random()*h*0.45,1.4,1.4);
  });
  et.mapping=THREE.EquirectangularReflectionMapping;
  scene.environment=et;
})();

/* ---------- Canvas-текстуры поверхностей ---------- */
function panelTexture(base,line,rivet){
  const t=canvasTex(256,256,(g,w,h)=>{
    g.fillStyle=base; g.fillRect(0,0,w,h);
    for(let k=0;k<260;k++){
      g.fillStyle='rgba('+(Math.random()<0.5?'255,255,255':'0,0,0')+','+(Math.random()*0.06).toFixed(3)+')';
      g.fillRect(Math.random()*w,Math.random()*h,3+Math.random()*18,2+Math.random()*8);
    }
    g.strokeStyle=line; g.lineWidth=3;
    for(let k=0;k<=2;k++){
      g.beginPath(); g.moveTo(k*w/2,0); g.lineTo(k*w/2,h); g.stroke();
      g.beginPath(); g.moveTo(0,k*h/2); g.lineTo(w,k*h/2); g.stroke();
    }
    g.strokeStyle='rgba(0,0,0,0.35)'; g.lineWidth=1.5; g.strokeRect(4,4,w-8,h-8);
    g.fillStyle=rivet;
    for(let x=16;x<w;x+=32)for(const y of [10,h-10]){g.beginPath();g.arc(x,y,2.6,0,7);g.fill();}
    for(let y=16;y<h;y+=32)for(const x of [10,w-10]){g.beginPath();g.arc(x,y,2.6,0,7);g.fill();}
    g.strokeStyle=line; g.lineWidth=2.5; g.strokeRect(w*0.3,h*0.3,w*0.4,h*0.4);
    for(const pr of [[0.34,0.34],[0.66,0.34],[0.34,0.66],[0.66,0.66]]){g.beginPath();g.arc(w*pr[0],h*pr[1],3,0,7);g.fill();}
  });
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}
const texPanel=panelTexture('#b9c1cf','rgba(40,48,64,0.55)','#6d7686');
const texPanelDark=panelTexture('#5b6577','rgba(10,14,22,0.6)','#2c333f');
const texRock=canvasTex(256,256,(g,w,h)=>{
  g.fillStyle='#8a8f99'; g.fillRect(0,0,w,h);
  for(let k=0;k<900;k++){
    g.fillStyle=Math.random()<0.5?'rgba(255,255,255,'+(Math.random()*0.12).toFixed(3)+')':'rgba(0,0,0,'+(Math.random()*0.16).toFixed(3)+')';
    g.beginPath(); g.arc(Math.random()*w,Math.random()*h,2+Math.random()*9,0,7); g.fill();
  }
  g.strokeStyle='rgba(30,30,36,0.35)'; g.lineWidth=1.4;
  for(let k=0;k<26;k++){
    g.beginPath(); let x=Math.random()*w,y=Math.random()*h; g.moveTo(x,y);
    for(let q=0;q<4;q++){x+=(Math.random()-0.5)*52;y+=(Math.random()-0.5)*52;g.lineTo(x,y);}
    g.stroke();
  }
});
texRock.wrapS=texRock.wrapT=THREE.RepeatWrapping;
const texHazard=canvasTex(128,128,(g,w,h)=>{
  g.fillStyle='#e8b91d'; g.fillRect(0,0,w,h); g.fillStyle='#15171c';
  for(let x=-h;x<w+h;x+=32){g.beginPath();g.moveTo(x,0);g.lineTo(x+16,0);g.lineTo(x+16+h,h);g.lineTo(x+h,h);g.fill();}
});
texHazard.wrapS=texHazard.wrapT=THREE.RepeatWrapping;
const texSolar=canvasTex(256,256,(g,w,h)=>{
  g.fillStyle='#123a6b'; g.fillRect(0,0,w,h);
  const cw=w/6,ch=h/6;
  for(let a=0;a<6;a++)for(let b=0;b<6;b++){
    const gr=g.createLinearGradient(a*cw,b*ch,(a+1)*cw,(b+1)*ch);
    gr.addColorStop(0,'#2a6bc9'); gr.addColorStop(0.5,'#17457f'); gr.addColorStop(1,'#0d2c56');
    g.fillStyle=gr; g.fillRect(a*cw+2,b*ch+2,cw-4,ch-4);
  }
  g.strokeStyle='rgba(200,225,255,0.5)'; g.lineWidth=1;
  for(let k=0;k<=6;k++){
    g.beginPath(); g.moveTo(k*cw,0); g.lineTo(k*cw,h); g.stroke();
    g.beginPath(); g.moveTo(0,k*ch); g.lineTo(w,k*ch); g.stroke();
  }
});
function screenTexture(title,color){
  const t=canvasTex(256,160,(g,w,h)=>{
    g.fillStyle='#04140c'; g.fillRect(0,0,w,h);
    g.fillStyle='rgba(255,255,255,0.05)';
    for(let k=0;k<100;k++)g.fillRect(Math.random()*w,Math.random()*h,2,1);
    g.font='bold 15px monospace'; g.fillStyle=color; g.fillText(title,10,20);
    g.strokeStyle=color; g.lineWidth=2; g.beginPath();
    for(let x=10;x<w-10;x+=12){const y=h*0.6-Math.sin(x*0.08)*18-Math.random()*8; if(x===10)g.moveTo(x,y); else g.lineTo(x,y);}
    g.stroke();
    g.lineWidth=1;
    for(let k=0;k<5;k++){g.beginPath();g.moveTo(10,h*0.6-40+k*14);g.lineTo(w-10,h*0.6-40+k*14);g.stroke();}
    g.fillStyle=color;
    for(let k=0;k<8;k++)g.fillRect(14+k*30,h-18,20,10);
  });
  return t;
}
const texScreen=screenTexture('DSM // POWER GRID','#3dff8a');
const texScreenCyan=screenTexture('DSM // STATION','#4dd7ff');

const matCache=new Map();
function mat(color,o){
  o=o||{};
  const tex=o.tex||null;
  const key=color+'|'+(o.emissive||0)+'|'+(o.ei===undefined?1:o.ei)+'|'+(o.transparent?1:0)+'|'+(o.opacity===undefined?1:o.opacity)+'|'+(o.side||0)+'|'+(o.r||0)+'|'+(o.m||0)+'|'+(o.flat?1:0)+'|'+(tex?tex.uuid:'');
  let m=matCache.get(key); if(m)return m;
  m=new THREE.MeshStandardMaterial({
    color:color, map:tex, bumpMap:o.bump||null, bumpScale:o.bumpScale||0,
    emissive:o.emissive||0x000000, emissiveIntensity:o.ei===undefined?1:o.ei,
    transparent:!!o.transparent, opacity:o.opacity===undefined?1:o.opacity,
    side:o.side||THREE.FrontSide,
    roughness:o.r===undefined?0.82:o.r, metalness:o.m||0,
    flatShading:!!o.flat, envMapIntensity:o.env===undefined?0.65:o.env,
  });
  matCache.set(key,m); return m;
}
function dynMat(color,emissive,ei,o){
  o=o||{};
  const mm=new THREE.MeshStandardMaterial({
    color:color, map:o.tex||null, bumpMap:o.bump||null,
    emissive:emissive||0x000000, emissiveIntensity:ei===undefined?1:ei,
    roughness:o.r===undefined?0.6:o.r, metalness:o.m||0,
    transparent:!!o.transparent, opacity:o.opacity===undefined?1:o.opacity,
    envMapIntensity:0.6,
  });
  if(o.emap&&o.tex){mm.emissiveMap=o.tex;mm.emissive.setHex(0xffffff);}
  return mm;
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
function GSPH(r){const k='s'+r;if(!geoCache.has(k))geoCache.set(k,new THREE.SphereGeometry(r,18,12));return geoCache.get(k);}
function GOCT(r){const k='o'+r;if(!geoCache.has(k))geoCache.set(k,new THREE.OctahedronGeometry(r));return geoCache.get(k);}
function GCAP(r,len){const k='cap'+r+','+len;if(!geoCache.has(k))geoCache.set(k,new THREE.CapsuleGeometry(r,len,4,10));return geoCache.get(k);}
function GRock(r,seed){
  const k='rock'+r+','+seed;
  if(geoCache.has(k))return geoCache.get(k);
  const geo=new THREE.IcosahedronGeometry(r,1);
  const pos=geo.attributes.position;
  let sd=seed*9301+49297;
  const rnd=()=>{sd=(sd*9301+49297)%233280;return sd/233280;};
  const jitter=new Map(); const v=new THREE.Vector3();
  for(let i2=0;i2<pos.count;i2++){
    v.fromBufferAttribute(pos,i2);
    const key=v.x.toFixed(2)+','+v.y.toFixed(2)+','+v.z.toFixed(2);
    if(!jitter.has(key))jitter.set(key,0.78+rnd()*0.45);
    const f=jitter.get(key);
    pos.setXYZ(i2,v.x*f,v.y*f,v.z*f);
  }
  geo.computeVertexNormals();
  geoCache.set(k,geo); return geo;
}
function addMesh(parent,geo,material,x,y,z){
  const m=new THREE.Mesh(geo,material); m.position.set(x,y,z);
  m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
}
function addBox(parent,w,h,d,x,y,z,color,o){return addMesh(parent,GBOX(w,h,d),o&&o.mat?o.mat:mat(color,o),x,y,z);}
function addCyl(parent,rt,rb,h,x,y,z,color,o,seg){return addMesh(parent,GCYL(rt,rb,h,seg),o&&o.mat?o.mat:mat(color,o),x,y,z);}
function addCone(parent,r,h,x,y,z,color,o,seg){return addMesh(parent,GCONE(r,h,seg||8),o&&o.mat?o.mat:mat(color,o),x,y,z);}
function addSph(parent,r,x,y,z,color,o){return addMesh(parent,GSPH(r),o&&o.mat?o.mat:mat(color,o),x,y,z);}
function addCap(parent,r,len,x,y,z,color,o){return addMesh(parent,GCAP(r,len),o&&o.mat?o.mat:mat(color,o),x,y,z);}
function addRock(parent,r,seed,x,y,z,color,o){
  const mm=addMesh(parent,GRock(r,seed),o&&o.mat?o.mat:mat(color,Object.assign({flat:true},o)),x,y,z);
  return mm;
}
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
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(WORLD_W,WORLD_H),new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:0.8,roughness:0.97,metalness:0.02}));
  ground.rotation.x=-Math.PI/2; ground.position.set(WORLD_W/2,0,WORLD_H/2);
  ground.receiveShadow=true; scene.add(ground);
  const outer=new THREE.Mesh(new THREE.CircleGeometry(7000,40),mat(0x6a6f78,{tex:texRock,bump:texRock,bumpScale:1.2,flat:true}));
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
  const shore=new THREE.Mesh(new THREE.RingGeometry(0.9,1.09,56),mat(0xc9b183,{tex:texRock,bump:texRock,bumpScale:0.4}));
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
  inst(new THREE.DodecahedronGeometry(15,0),mat(0x8a9099,{tex:texRock,bump:texRock,bumpScale:0.7,flat:true}),byKind.rock,(o,d)=>{o.position.set(d.x,7*d.s,d.y);o.rotation.set(d.rot,d.rot*2,d.rot);o.scale.setScalar(d.s);});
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
    addBox(g,68,20,24,0,6,0,0xa08a6e,{tex:texPanelDark});
    addBox(g,52,14,18,-4,20,0,0xb59f83,{tex:texPanel,m:0.4,r:0.5});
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
  const panelColor=b.type==='doorH'||b.type==='airlock'?0x3f8fb8:(b.type==='doorR'?0x8a95a8:0x9a7648);
  const thick=Math.min(w,h)*0.34;
  const frameM=mat(0x39415a,{tex:texPanelDark,m:0.45,r:0.5});
  const beamM=mat(kind==='doorH'?0x2b6a8f:0x4d5566,{tex:texPanel,m:0.5,r:0.45});
  const panelM=mat(panelColor,{tex:texPanel,m:0.45,r:0.42,emissive:kind==='doorH'?0x0d3a4d:0x000000,ei:0.7});
  const goldM=mat(0xffd24d,{m:0.8,r:0.3,emissive:0x8a6414,ei:0.4});
  const winM=mat(0x9fd8ff,{r:0.1,m:0.1,env:1.1,emissive:0x2a7a9c,ei:1.3});
  let panel;
  if(w>=h){
    for(const sx of [-1,1]){
      addBox(g,10,H+10,h*0.92,sx*(w/2-5),7+(H+10)/2,0,0,{mat:frameM});
      addBox(g,11,9,h*0.94,sx*(w/2-5),11.5,0,0,{tex:texHazard,r:0.6});
      addBox(g,3,H*0.42,3,sx*(w/2-5),7+H*0.55,h*0.3,0,{mat:winM});
      addBox(g,3,H*0.42,3,sx*(w/2-5),7+H*0.55,-h*0.3,0,{mat:winM});
    }
    addBox(g,w,10,h*0.92,0,7+H+3,0,0,{mat:beamM});
    addBox(g,w*0.5,3,3,0,7+H+9,h*0.24,0,{mat:winM});
    panel=addBox(g,w*0.8,H-4,thick,0,7+(H-4)/2,0,0,{mat:panelM});
    addBox(panel,w*0.34,4.5,2,0,9,thick/2+1,0,{mat:winM});
    addBox(panel,w*0.34,4.5,2,0,9,-thick/2-1,0,{mat:winM});
    addBox(panel,9,3,3,w*0.24,-2,thick/2+2,0,{mat:goldM});
    addBox(panel,w*0.8,6,2,0,-(H-4)/2+5,thick/2+1,0,{tex:texHazard,r:0.6});
    dyn.slide={axis:'x',base:0,amount:w*0.5};
  }else{
    for(const sz of [-1,1]){
      addBox(g,w*0.92,H+10,10,0,7+(H+10)/2,sz*(h/2-5),0,{mat:frameM});
      addBox(g,w*0.94,9,11,0.0,11.5,sz*(h/2-5),0,{tex:texHazard,r:0.6});
      addBox(g,3,H*0.42,3,w*0.3,7+H*0.55,sz*(h/2-5),0,{mat:winM});
      addBox(g,3,H*0.42,3,-w*0.3,7+H*0.55,sz*(h/2-5),0,{mat:winM});
    }
    addBox(g,w*0.92,10,h,0,7+H+3,0,0,{mat:beamM});
    addBox(g,3,3,h*0.5,w*0.24,7+H+9,0,0,{mat:winM});
    panel=addBox(g,thick,H-4,h*0.8,0,7+(H-4)/2,0,0,{mat:panelM});
    addBox(panel,2,4.5,h*0.34,thick/2+1,9,0,0,{mat:winM});
    addBox(panel,2,4.5,h*0.34,-thick/2-1,9,0,0,{mat:winM});
    addBox(panel,3,3,9,thick/2+2,-2,h*0.24,0,{mat:goldM});
    addBox(panel,2,6,h*0.8,thick/2+1,-(H-4)/2+5,0,0,{tex:texHazard,r:0.6});
    dyn.slide={axis:'z',base:0,amount:h*0.5};
  }
  dyn.panel=panel;
  if(kind==='doorH'){
    const lm=dynMat(0xff5c5c,0xff2222,1.4,{r:0.3});
    const capM=mat(0x222831,{m:0.6,r:0.4});
    addBox(g,w>=h?10:16,4,w>=h?16:10,w>=h?w/2-8:0,7+H+10,w>=h?0:h/2-8,0,{mat:capM});
    addSph(g,4.5,w>=h?w/2-8:0,7+H+14,w>=h?0:h/2-8,0,{mat:lm});
    dyn.doorLightMat=lm;
  }
}
function buildAirlock(g,b,def,dyn){
  const w=b.w,h=b.h;
  const glassM=mat(0x9fd8ff,{transparent:true,opacity:0.3,r:0.08,m:0.1,env:1.2,emissive:0x1d4a63,ei:0.6});
  const postM=mat(0x39415a,{tex:texPanelDark,m:0.5,r:0.45});
  const beamM=mat(0x2b6a8f,{tex:texPanel,m:0.5,r:0.45});
  for(const [cx,cz] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
    addCyl(g,5.5,6.5,62,cx*(w/2-5),38,cz*(h/2-5),0,{mat:postM},10);
    addBox(g,11,8,11,cx*(w/2-5),10,cz*(h/2-5),0,{tex:texHazard,r:0.6});
  }
  addBox(g,w,8,h*0.14,0,66,-(h/2-4),0,{mat:beamM}); addBox(g,w,8,h*0.14,0,66,(h/2-4),0,{mat:beamM});
  addBox(g,w*0.14,8,h,-(w/2-4),66,0,0,{mat:beamM}); addBox(g,w*0.14,8,h,(w/2-4),66,0,0,{mat:beamM});
  addBox(g,w-13,46,3,0,35,-(h/2-2),0,{mat:glassM});
  addBox(g,3,46,h-13,-(w/2-2),35,0,0,{mat:glassM});
  addBox(g,3,46,h-13,(w/2-2),35,0,0,{mat:glassM});
  for(const mx of [-w/6,w/6])addBox(g,3.5,46,4,mx,35,-(h/2-2),0,{mat:postM});
  for(const mz of [-h/6,h/6]){addBox(g,4,46,3.5,-(w/2-2),35,mz,0,{mat:postM});addBox(g,4,46,3.5,(w/2-2),35,mz,0,{mat:postM});}
  const winM=mat(0x9fd8ff,{r:0.1,m:0.1,env:1.1,emissive:0x2a7a9c,ei:1.3});
  const panelM=mat(0x3f8fb8,{tex:texPanel,m:0.45,r:0.42,emissive:0x0d3a4d,ei:0.7});
  const panel=addBox(g,44,52,6,-w/4+22,34,h/2-3,0,{mat:panelM});
  addBox(panel,24,5,2,0,10,4,0,{mat:winM});
  addBox(panel,44,6,2,0,-21,4,0,{tex:texHazard,r:0.6});
  addBox(g,w*0.7,3.5,9,0,8,h/2-4,0,{tex:texHazard,r:0.6});
  dyn.panel=panel; dyn.slide={axis:'x',base:panel.position.x,amount:34};
  const lm=dynMat(0xff5c5c,0xff2222,1.4,{r:0.3}); addSph(g,5,0,74,h/2-4,0,{mat:lm}); dyn.doorLightMat=lm;
}
function buildLander(g,dyn){
  const hullM=mat(0xb9c2d4,{tex:texPanel,m:0.55,r:0.38});
  const noseM=mat(0xcdd7e8,{tex:texPanel,m:0.6,r:0.3});
  const darkM=mat(0x39415a,{tex:texPanelDark,m:0.5,r:0.5});
  const orgM=mat(0xe07f13,{m:0.3,r:0.5});
  const tankM=mat(0xd7dee9,{m:0.85,r:0.22});
  const hull=addCyl(g,25,25,148,0,38,0,0,{mat:hullM},20); hull.rotation.z=Math.PI/2;
  const nose=addSph(g,25,72,38,0,0,{mat:noseM}); nose.scale.set(1.25,1,1);
  const tail=addCone(g,21,30,-86,38,0,0x8a93a5,{tex:texPanelDark,m:0.5,r:0.45},16); tail.rotation.z=Math.PI/2;
  const bell=addCyl(g,12,6,14,-102,38,0,0x2c211c,{m:0.7,r:0.35},14); bell.rotation.z=Math.PI/2;
  const eglow=makeGlow(26,0xff9c42,0.45); eglow.position.set(-112,38,0); g.add(eglow);
  const band=addCyl(g,26,26,14,16,38,0,0,{mat:orgM},20); band.rotation.z=Math.PI/2;
  const band2=addCyl(g,26,26,6,-40,38,0,0,{mat:darkM},20); band2.rotation.z=Math.PI/2;
  for(const tz of [-13,0,13]){
    const tk=addCyl(g,6.5,6.5,26,-8,64,tz,0,{mat:tankM},12); tk.rotation.z=Math.PI/2;
    addSph(g,6.5,5,64,tz,0,{mat:tankM}); addSph(g,6.5,-21,64,tz,0,{mat:tankM});
    addCyl(g,1.6,1.6,8,-8,58,tz,0,{mat:darkM},8);
  }
  const fin=addBox(g,32,22,3.5,-54,60,0,0,{mat:orgM}); fin.rotation.z=0.35;
  const glassM=mat(0x57c7ff,{transparent:true,opacity:0.88,r:0.08,m:0.2,env:1.3,emissive:0x1d6a9c,ei:0.8});
  const cock=addSph(g,14,44,56,0,0,{mat:glassM}); cock.scale.set(1.3,0.75,1.05);
  const winM=mat(0xffd9a0,{emissive:0xcc8a2a,ei:1.6,r:0.3});
  for(const wx of [-16,2,20])addBox(g,10,5,2.5,wx,44,24.6,0,{mat:winM});
  for(const wx of [-16,2,20])addBox(g,10,5,2.5,wx,44,-24.6,0,{mat:winM});
  // антенна-тарелка (вращается)
  const dishSpin=new THREE.Group(); dishSpin.position.set(-34,66,0); g.add(dishSpin); dyn.dishSpin=dishSpin;
  addCyl(dishSpin,2.4,3,16,0,4,0,0,{mat:darkM},8);
  const dishM=mat(0xdfe8f5,{m:0.5,r:0.35});
  const dish=new THREE.Mesh(new THREE.SphereGeometry(15,20,10,0,Math.PI*2,0,0.95),new THREE.MeshStandardMaterial({color:0xdfe8f5,side:THREE.DoubleSide,roughness:0.35,metalness:0.5,envMapIntensity:0.8}));
  dish.position.y=14; dish.rotation.x=Math.PI*0.8; dish.castShadow=true; dishSpin.add(dish);
  const farm=addCyl(dishSpin,1,1,13,0,17,8,0,{mat:darkM},6); farm.rotation.x=0.9;
  addSph(dishSpin,2.4,0,19,12,0,{mat:orgM});
  const whip=addCyl(g,0.9,1.4,26,52,72,0,0,{mat:darkM},6); whip.rotation.z=0.18;
  for(const [lx,lz] of [[-46,-19],[46,-19],[-46,19],[46,19]]){
    const leg=new THREE.Group(); leg.position.set(lx,32,lz); leg.rotation.z=lx<0?0.34:-0.34; leg.rotation.x=lz>0?-0.3:0.3; g.add(leg);
    addBox(leg,5.5,34,5.5,0,-15,0,0,{mat:darkM});
    addCyl(leg,2.2,2.2,24,3.4,-12,0,0,{mat:tankM},8);
    const fx=lx+(lx<0?-11:11), fz=lz+(lz<0?-10:10);
    addBox(g,17,4.5,17,fx,4,fz,0,{mat:darkM});
    addCyl(g,3,3.6,9,fx,9,fz,0,{mat:tankM},8);
  }
  // лестница к люку
  addBox(g,2.2,36,2.2,18,26,25.6,0,{mat:darkM}); addBox(g,2.2,36,2.2,28,26,25.6,0,{mat:darkM});
  for(let i=0;i<6;i++)addBox(g,11,1.8,1.8,23,12+i*6,25.6,0,{mat:tankM});
  addBox(g,12,16,2.5,23,40,24.8,0,{mat:orgM});
  // ящики у корпуса
  const crate=addBox(g,20,13,15,34,10,-21,0,{mat:mat(0x8a7a58,{tex:texPanelDark,r:0.7})}); crate.rotation.y=0.4;
  const crate2=addBox(g,15,11,13,36,8,-34,0,{mat:hullM}); crate2.rotation.y=-0.25;
  const wing=new THREE.Group(); wing.position.set(-16,44,-40); wing.rotation.x=0.5; g.add(wing);
  addBox(wing,74,2.6,36,0,-1,0,0,{mat:darkM});
  addBox(wing,72,1.8,34,0,1,0,0,{tex:texSolar,m:0.65,r:0.3,env:1});
  const lm=dynMat(0xff5c5c,0xff2222,1.6,{r:0.3}); addSph(g,5,0,68,0,0,{mat:lm}); dyn.landerLightMat=lm;
  const lab=makeLabel('ГОРИЗОНТ-7 ⚡+40',17,'#ffd9a0'); lab.position.set(0,104,0); g.add(lab);
}
function buildBuildingMesh(b){
  const def=API.BUILD_MAP[b.type];
  const g=new THREE.Group(); const dyn={};
  if(b.type==='lander'){ buildLander(g,dyn); g.userData.dyn=dyn; return g; }
  const w=b.w,h=b.h,kind=def.kind;
  const panelDark=mat(0x59616f,{tex:texPanelDark,m:0.35,r:0.55});
  const frameM=mat(0x39415a,{tex:texPanelDark,m:0.45,r:0.5});
  const metalM=mat(0x9aa5b8,{m:0.75,r:0.35});
  const scrM=()=>dynMat(0x061208,0xffffff,0.85,{tex:texScreenCyan,emap:true,r:0.4});
  if(def.floor&&kind!=='furn'){
    const fc=b.type==='floorH'?0x6b7686:0x767c88;
    addBox(g,w,7,h,0,3.5,0,fc,{tex:texPanelDark,m:0.3,r:0.6});
    addBox(g,w,2.5,3,0,7.5,-(h/2-1.5),0,{mat:frameM}); addBox(g,w,2.5,3,0,7.5,(h/2-1.5),0,{mat:frameM});
    addBox(g,3,2.5,h,-(w/2-1.5),7.5,0,0,{mat:frameM}); addBox(g,3,2.5,h,(w/2-1.5),7.5,0,0,{mat:frameM});
    if(b.type==='floorH'){
      const em={emissive:0x2a9fd8,ei:1.2,r:0.4};
      addBox(g,w,1.8,3,0,8.6,-(h/2-2),0x57c7ff,em); addBox(g,w,1.8,3,0,8.6,(h/2-2),0x57c7ff,em);
      addBox(g,3,1.8,h, -(w/2-2),8.6,0,0x57c7ff,em); addBox(g,3,1.8,h,(w/2-2),8.6,0,0x57c7ff,em);
    }
    if(b.type==='stairs'){
      for(let k2=0;k2<5;k2++)addBox(g,w-8,3.6,9,0,8+k2*3.2,-h/2+10+k2*11,0,{mat:panelDark});
      addBox(g,4,3,h-4,-(w/2-5),10,0,0,{mat:frameM}); addBox(g,4,3,h-4,(w/2-5),10,0,0,{mat:frameM});
    }
    if(b.type==='rail'){
      const n=Math.max(2,Math.floor(Math.max(w,h)/16));
      for(let k2=0;k2<=n;k2++){
        const fx=w>=h?-w/2+w*k2/n:0, fz=w>=h?0:-h/2+h*k2/n;
        addBox(g,3,16,3,fx,14,fz,0,{mat:metalM});
      }
      addBox(g,w,3.5,4,0,23,0,0,{mat:metalM});
    }
    if(b.type==='wireline'){
      for(const px of [-w/2+6,0,w/2-6])addBox(g,4,20,4,px,16,0,0,{mat:frameM});
      const c1=addBox(g,w/2,2.4,3.4,-w/4,24.5,0,0xd98a4a,{r:0.5}); c1.rotation.z=0.16;
      const c2=addBox(g,w/2,2.4,3.4,w/4,24.5,0,0xd98a4a,{r:0.5}); c2.rotation.z=-0.16;
    }
    g.userData.dyn=dyn; return g;
  }
  addBox(g,w,7,h,0,3.5,0,0,{mat:panelDark}); // платформа
  const H=54;
  switch(kind){
    case 'wall': case 'wallH': case 'glassW': case 'column':{
      if(kind==='column'){
        addCyl(g,21,25,10,0,12,0,0x6d7484,{tex:texPanelDark,m:0.4,r:0.5},12);
        addCyl(g,13,16,58,0,44,0,0x8d97a8,{tex:texPanel,m:0.5,r:0.4},14);
        const r1=addMesh(g,new THREE.TorusGeometry(15.5,2.2,8,18),metalM,0,20,0); r1.rotation.x=Math.PI/2;
        const r2=addMesh(g,new THREE.TorusGeometry(14.5,2.2,8,18),metalM,0,68,0); r2.rotation.x=Math.PI/2;
        addCyl(g,19,19,8,0,76,0,0x6d7484,{tex:texPanelDark,m:0.4,r:0.5},12);
        addBox(g,26,5,26,0,82,0,0,{mat:frameM});
      }else if(kind==='glassW'){
        const gm=mat(0x9fd8ff,{transparent:true,opacity:0.27,r:0.07,m:0.1,env:1.25,emissive:0x14405a,ei:0.55});
        const glass=addBox(g,w,H,h,0,7+H/2,0,0,{mat:gm}); glass.castShadow=false;
        addBox(g,w+3,7,h+3,0,7+H+2,0,0,{mat:frameM});
        addBox(g,w+3,6,h+3,0,10,0,0,{mat:frameM});
        for(const [cx,cz] of [[-1,-1],[1,-1],[-1,1],[1,1]])addBox(g,6,H,6,cx*(w/2-3),7+H/2,cz*(h/2-3),0,{mat:frameM});
        if(w>=h)for(const fx of [-w/6,w/6])addBox(g,3.5,H,3.5,fx,7+H/2,h/2-1.5,0,{mat:frameM});
        else for(const fz of [-h/6,h/6])addBox(g,3.5,H,3.5,w/2-1.5,7+H/2,fz,0,{mat:frameM});
      }else{
        const col=b.type==='wallR'?0x7d8595:(kind==='wallH'?0x64768a:0x9aa3b5);
        const colM=mat(col,{tex:b.type==='wallR'?texPanelDark:texPanel,m:0.35,r:0.55,bump:texPanel,bumpScale:0.15});
        addBox(g,w,H,h,0,7+H/2,0,0,{mat:colM});
        addBox(g,w+3,7,h+3,0,7+H+2,0,kind==='wallH'?0x2b6a8f:0x4d5566,{tex:texPanelDark,m:0.45,r:0.5});
        addBox(g,w+2,4,h+2,0,9.5,0,0,{mat:frameM});
        if(w>=h){
          for(const fx of [-0.28,0,0.28]){
            addBox(g,4,H*0.8,2.5,fx*w,7+H/2,h/2+1.2,0,{mat:frameM});
            addBox(g,4,H*0.8,2.5,fx*w,7+H/2,-(h/2+1.2),0,{mat:frameM});
          }
        }else{
          for(const fz of [-0.28,0,0.28]){
            addBox(g,2.5,H*0.8,4,w/2+1.2,7+H/2,fz*h,0,{mat:frameM});
            addBox(g,2.5,H*0.8,4,-(w/2+1.2),7+H/2,fz*h,0,{mat:frameM});
          }
        }
        if(b.type==='wallR')for(const [rx,rz] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
          addSph(g,3.4,rx*(w/2-7),7+H+6,rz*(h/2-7),0,{mat:frameM});
        }
        if(kind==='wallH'){
          const em={emissive:0x2a9fd8,ei:1.5,r:0.4};
          addBox(g,w*0.5,2.5,2.5,0,7+H-6,h/2+1.6,0x57c7ff,em); addBox(g,w*0.5,2.5,2.5,0,7+H-6,-(h/2+1.6),0x57c7ff,em);
        }
      }
      break;}
    case 'door': case 'doorH':{
      if(b.type==='airlock')buildAirlock(g,b,def,dyn); else buildDoor(g,b,def,dyn);
      break;}
    case 'bed':{
      const woodM=mat(0x6a5138,{tex:texPanelDark,r:0.7});
      addBox(g,w,10,h,0,12,0,0,{mat:woodM});
      addBox(g,w,17,6,0,22,-(h/2-3),0,{mat:woodM});
      addBox(g,w-6,9,h-6,0,21,0,0xdfe8ff,{r:0.85});
      addBox(g,w-8,5,h*0.44,0,25,h*0.18,0x7aa2d9,{r:0.85});
      for(let k2=0;k2<3;k2++)addBox(g,w-8,1.8,2.4,0,27.8,h*0.05+k2*h*0.09,0x5d84b8,{r:0.85});
      const pil=addBox(g,w*0.6,6,14,0,26,-(h/2-11),0xffffff,{r:0.9}); pil.rotation.x=-0.15;
      addBox(g,14,16,12,w/2-9,22,h/2-8,0,{mat:frameM});
      addSph(g,4,w/2-9,33,h/2-8,0xffd24d,{emissive:0xaa7714,ei:1.4,r:0.4});
      break;}
    case 'chest':{
      const woodM=mat(0x9a7a4c,{tex:texPanelDark,r:0.75,bump:texPanelDark,bumpScale:0.2});
      addBox(g,w,26,h,0,20,0,0,{mat:woodM});
      addBox(g,w+4,11,h+4,0,38,0,0,{mat:woodM});
      for(const bx of [-w/4,w/4])addBox(g,6,40,6,bx,24,0,0,{mat:frameM});
      addBox(g,9,13,4,0,30,h/2+2,0xffd24d,{emissive:0x8a6414,ei:0.5,m:0.7,r:0.35});
      const tor=addMesh(g,new THREE.TorusGeometry(5,1.4,8,14,Math.PI),metalM,0,36,h/2+2);
      break;}
    case 'furn':{
      const cols=[0xc95a4a,0x4a90c9,0x77c95a,0xffd24d,0xb07bff];
      addBox(g,w,34,h,0,24,0,0x7a5a44,{tex:texRock,bump:texRock,bumpScale:0.4,r:0.9});
      addCyl(g,7,9,22,w/2-12,50,-h/4,0x2c211c,{m:0.4,r:0.6},10);
      const tor=addMesh(g,new THREE.TorusGeometry(7.5,1.8,8,16),frameM,w/2-12,61,-h/4); tor.rotation.x=Math.PI/2;
      for(let i=0;i<3;i++){
        addBox(g,w-4,3,h-4,0,14+i*13,0,0x8a6a45,{r:0.8});
        for(let j2=0;j2<3;j2++)addBox(g,9,8,9,-w/3+j2*w/3,20+i*13,(j2%2?3:-3),cols[(b.uid+i*3+j2)%5],{r:0.5,m:0.3});
      }
      addBox(g,w*0.5,14,3,0,20,h/2+1,0x241a12,{r:0.7});
      addBox(g,w*0.36,2.2,1.6,0,19,h/2+3,0xff9c42,{emissive:0xd85a1d,ei:1.6});
      break;}
    case 'lamp':{
      const bh2=buildingHeight(b);
      const lm=dynMat(0x6a727f,0xffca4a,0.1,{r:0.35});
      if(b.type==='flood'){
        for(let a=0;a<3;a++){
          const ang=a*Math.PI*2/3+0.5;
          const leg=addCyl(g,1.8,2.4,bh2*0.62,Math.cos(ang)*10,bh2*0.3,Math.sin(ang)*10,0,{mat:frameM},8);
          leg.rotation.z=Math.cos(ang)*0.38; leg.rotation.x=-Math.sin(ang)*0.38;
        }
        const head=new THREE.Group(); head.position.set(0,bh2-8,0); head.rotation.x=-0.42; g.add(head);
        addBox(head,24,15,11,0,0,0,0,{mat:frameM});
        addBox(head,19,10.5,2.5,0,0,6.5,0,{mat:lm});
        addBox(head,26,3,13,0,9,0,0,{mat:metalM});
      }else{
        addCyl(g,3,4.5,bh2-18,0,(bh2-18)/2+7,0,0,{mat:frameM},8);
        addCyl(g,7,9,5,0,bh2-15,0,0,{mat:metalM},10);
        const bulb=addSph(g,b.type==='flood'?10:7.5,0,bh2-4,0,0,{mat:lm}); bulb.castShadow=false;
        addCone(g,10,8,0,bh2+3,0,0,{mat:frameM},10);
      }
      dyn.lampMat=lm;
      const gl=new THREE.Sprite(lampGlowMat); gl.position.set(0,bh2-4,0);
      const ls=(def.light||170)*1.25; gl.scale.set(ls,ls,1); gl.visible=false; g.add(gl); dyn.glow=gl;
      break;}
    case 'alarm':{
      addCyl(g,10,13,12,0,13,0,0x5a3a3a,{tex:texPanelDark,m:0.4,r:0.5},12);
      const am=dynMat(0xa33333,0xff2222,0.15,{r:0.35}); addSph(g,10,0,24,0,0,{mat:am}); dyn.alarmMat=am;
      const t1=addMesh(g,new THREE.TorusGeometry(10,1.3,8,20),frameM,0,24,0); t1.rotation.x=Math.PI/2;
      const t2=addMesh(g,new THREE.TorusGeometry(7,1.1,8,18),frameM,0,28,0); t2.rotation.x=Math.PI/2;
      break;}
    case 'camera':{
      addCyl(g,7,9,8,0,11,0,0,{mat:frameM},12);
      addCyl(g,3,4,20,0,24,0,0,{mat:frameM},8);
      const head=new THREE.Group(); head.position.set(0,36,0); head.rotation.y=0.6; g.add(head);
      addBox(head,24,15,24,0,0,0,0x2c3444,{tex:texPanelDark,m:0.5,r:0.45});
      addCyl(head,6.5,7.5,8,0,0,13,0,{mat:frameM},14).rotation.x=Math.PI/2;
      const lens=addCyl(head,4.6,4.6,2,0,0,17.5,0x0c1c2c,{r:0.1,m:0.2,env:1.2},14); lens.rotation.x=Math.PI/2; lens.castShadow=false;
      const em=dynMat(0x57c7ff,0x2a9fd8,0.8,{r:0.3}); addSph(head,2,0,0,18.6,0,{mat:em}); dyn.eyeMat=em;
      addBox(head,3,10,16,-13,2,0,0,{mat:frameM}); addBox(head,3,10,16,13,2,0,0,{mat:frameM});
      break;}
    case 'monitor':{
      addBox(g,14,16,10,0,15,0,0,{mat:frameM});
      addBox(g,w,4,h,0,24,0,0,{mat:panelDark});
      addBox(g,w*0.55,2,9,0,27,h*0.18,0x222831,{m:0.4,r:0.5});
      const scr=new THREE.Group(); scr.position.set(0,48,-h/2+6); scr.rotation.x=-0.1; g.add(scr);
      addBox(scr,w,38,4,0,0,0,0,{mat:frameM});
      const sm=dynMat(0x061208,0xffffff,0.12,{tex:texScreen,emap:true,r:0.35});
      addBox(scr,w-7,31,2,0,0,2.6,0,{mat:sm}); dyn.screenMat=sm;
      break;}
    case 'solar':{
      for(const lx of [-w/4,w/4]){
        addBox(g,5,24,5,lx,18,h*0.24,0,{mat:frameM});
        addBox(g,5,10,5,lx,12,-h*0.2,0,{mat:frameM});
      }
      const ax=addCyl(g,3,3,w*0.7,0,28,h*0.05,0,{mat:metalM},10); ax.rotation.z=Math.PI/2;
      const sub=new THREE.Group(); sub.position.set(0,28,h*0.02); sub.rotation.x=-0.46; g.add(sub);
      addBox(sub,w,3,h,0,0,0,0,{mat:frameM});
      addBox(sub,w-3,1.8,h-3,0,2.2,0,0,{tex:texSolar,m:0.65,r:0.28,env:1});
      addBox(sub,w,2,3,0,2.4,h/2-1.5,0,{mat:metalM}); addBox(sub,w,2,3,0,2.4,-(h/2-1.5),0,{mat:metalM});
      break;}
    case 'thermalG': case 'radioG':{
      const hot=kind==='thermalG';
      addBox(g,w,32,h,0,23,0,hot?0x7a4a34:0x4a5a48,{tex:texPanel,m:0.4,r:0.5});
      addBox(g,w,4,3,0,10,h/2+1,0,{tex:texHazard,r:0.6});
      for(const px of [-w/4,w/4]){
        addCyl(g,6,8,32,px,54,-h/4,0x2c211c,{m:0.5,r:0.5},10);
        const rim=addMesh(g,new THREE.TorusGeometry(6.4,1.5,8,14),frameM,px,70,-h/4); rim.rotation.x=Math.PI/2;
      }
      const pipe1=addCyl(g,3.2,3.2,26,-w/2+3,32,h/4,0,{mat:metalM},10);
      addSph(g,4.4,-w/2+3,45,h/4,0,{mat:metalM});
      const cm=dynMat(hot?0xff9c42:0x8dff57,hot?0xd85a1d:0x3f9c1d,0.2,{r:0.3});
      addSph(g,11,0,32,h/2-3,0,{mat:cm}); dyn.coreMat=cm;
      const ring=addMesh(g,new THREE.TorusGeometry(12.5,2,8,20),metalM,0,32,h/2-2);
      for(let i=0;i<3;i++)addBox(g,w*0.7,3,2,w*0.0,16+i*6,h/2+1,0,{mat:frameM});
      break;}
    case 'battery':{
      addBox(g,w,34,h,0,24,0,0x4a6f9c,{tex:texPanel,m:0.45,r:0.45});
      addBox(g,w*0.72,7,h*0.72,0,44,0,0,{mat:frameM});
      addBox(g,w,4,3,0,10,h/2+1,0,{tex:texHazard,r:0.6});
      for(const tx of [-w/5,w/5]){
        addCyl(g,4,4.6,9,tx,50,0,0,{mat:metalM},8);
        addSph(g,4.6,tx,55,0,0xff5c5c,{emissive:0x8c1d1d,ei:0.7,r:0.4});
      }
      const bgGeo=new THREE.BoxGeometry(1,3.5,3.5); bgGeo.translate(0.5,0,0);
      const charge=new THREE.Mesh(bgGeo,dynMat(0x4dff7a,0x1d8c3a,1.2,{r:0.4}));
      charge.position.set(-(w-16)/2+2,30,h/2+1); charge.castShadow=false; g.add(charge);
      addBox(g,w-14,5,2,0,30,h/2+0.5,0x101826,{r:0.5});
      addBox(g,w-14,2,2,0,35.5,h/2+0.8,0,{mat:metalM});
      dyn.charge=charge; dyn.chargeW=w-16;
      break;}
    case 'distrib':{
      addBox(g,w,38,h,0,26,0,0x3d4a63,{tex:texPanelDark,m:0.45,r:0.5});
      addBox(g,w*0.8,20,2.5,0,30,h/2+1,0,{mat:scrM()});
      const m1=dynMat(0x8a9410,0x4dff7a,0.2,{r:0.3}), m2=dynMat(0xffd24d,0xffd24d,0.9,{r:0.3});
      addSph(g,4,-11,50,h/2+1,0,{mat:m1}); addSph(g,4,10,50,h/2+1,0,{mat:m2});
      dyn.lightMats=[m1,m2];
      for(let i=0;i<4;i++){
        const px=-w/3+i*w/4.5;
        const port=addCyl(g,3,3.4,5,px,14,h/2+2,0,{mat:frameM},10); port.rotation.x=Math.PI/2;
        const pr=addMesh(g,new THREE.TorusGeometry(3.2,1,8,12),metalM,px,14,h/2+4.5);
      }
      addBox(g,w,5,3,0,8,h/2+1,0,{tex:texHazard,r:0.6});
      break;}
    case 'o2gen':{
      const gm=mat(0x7fb8d9,{transparent:true,opacity:0.45,r:0.1,m:0.1,env:1.1,emissive:0x1d4a63,ei:0.5});
      const lm2=mat(0x9fd0e8,{transparent:true,opacity:0.6,emissive:0x1d6a9c,ei:0.7,r:0.2});
      dyn.bubbles=[];
      for(const tx of [-13,13]){
        const glass=addCyl(g,10,10,46,tx,32,0,0,{mat:gm},16); glass.castShadow=false;
        const liq=addCyl(g,8.4,8.4,30,tx,24,0,0,{mat:lm2},14); liq.castShadow=false;
        addCyl(g,11,11,6,tx,57,0,0,{mat:frameM},14);
        addCyl(g,11,11,6,tx,8,0,0,{mat:frameM},14);
        for(let i2=0;i2<3;i2++){const bs=addSph(g,2.6,tx+(i2-1)*3,14+i2*10,5,0xffffff,{transparent:true,opacity:0.8,r:0.1,env:1}); bs.castShadow=false; dyn.bubbles.push(bs);}
      }
      const pipeT=addCyl(g,3,3,26,0,60,0,0,{mat:metalM},10); pipeT.rotation.z=Math.PI/2;
      addBox(g,w,10,h,0,10,0,0,{mat:frameM});
      const gauge=addCyl(g,4.5,4.5,2.5,0,44,h/2+1,0xffffff,{r:0.3},14); gauge.rotation.x=Math.PI/2;
      break;}
    case 'co2f':{
      addBox(g,w,38,h,0,26,0,0x5a6a7d,{tex:texPanel,m:0.4,r:0.5});
      const fan=new THREE.Group(); fan.position.set(0,30,h/2+3); g.add(fan); dyn.fan=fan;
      addSph(fan,3.6,0,0,0,0,{mat:frameM});
      for(let i2=0;i2<5;i2++){
        const bp=new THREE.Group(); bp.rotation.z=i2*Math.PI*2/5; fan.add(bp);
        const bl=addBox(bp,5,13,1.2,0,8,0,0,{mat:metalM}); bl.rotation.y=0.5;
      }
      for(const rr of [8.5,13.5,18.5])addMesh(g,new THREE.TorusGeometry(rr,1.2,8,26),frameM,0,30,h/2+4.2);
      for(let i2=0;i2<3;i2++)addBox(g,w-14,3.5,2.5,0,13+i2*0,h/2+1,0,{mat:frameM});
      break;}
    case 'heater':{
      addBox(g,w,26,h,0,20,0,0x5a3a2a,{tex:texPanelDark,m:0.35,r:0.6});
      for(let i2=-2;i2<=2;i2++)addBox(g,3,20,7,i2*(w/5.2),21,h/2-1.5,0,{mat:frameM});
      const cm=dynMat(0xff9c42,0xd85a1d,0.15,{r:0.4});
      for(let i2=0;i2<3;i2++)addBox(g,w-12,3,3,0,16+i2*7,h/2+2,0,{mat:cm});
      dyn.coilMat=cm;
      const hp=addCyl(g,3,3,18,w/2-6,40,-h/5,0,{mat:metalM},10); hp.rotation.z=0.25;
      break;}
    case 'condenser':{
      addBox(g,w,26,h,0,20,0,0x4a7a7d,{tex:texPanel,m:0.4,r:0.5});
      const wat=addCyl(g,9,11,26,w/5,44,0,0xbfe9ff,{transparent:true,opacity:0.7,emissive:0x1d4a63,ei:0.5,r:0.15,env:1},14); wat.castShadow=false;
      addCyl(g,10.5,10.5,4,w/5,58,0,0,{mat:frameM},14);
      const pp=addCyl(g,2.6,2.6,22,w/5,38,h/3,0,{mat:metalM},8); pp.rotation.x=0.5;
      addCone(g,4,8,w/5,26,h/2-2,0,{mat:metalM},8).rotation.x=Math.PI;
      addBox(g,w*0.7,4,h*0.5,0,9,h/4,0,{mat:frameM});
      break;}
    case 'repairSt':{
      addBox(g,w,30,h,0,22,0,0xdfe6f2,{tex:texPanel,m:0.4,r:0.45});
      addBox(g,11,4,32,0,39,0,0xe33a3a,{emissive:0x8c1d1d,ei:0.5,r:0.4});
      addBox(g,32,4,11,0,39,0,0xe33a3a,{emissive:0x8c1d1d,ei:0.5,r:0.4});
      addBox(g,8,24,8,-(w/2-6),26,h/2+4,0,{mat:metalM});
      addBox(g,8,24,8,(w/2-6),26,h/2+4,0,{mat:metalM});
      addSph(g,3.6,-(w/2-6),40,h/2+4,0x4dff7a,{emissive:0x1d8c3a,ei:1.6,r:0.3});
      addSph(g,3.6,(w/2-6),40,h/2+4,0x4dff7a,{emissive:0x1d8c3a,ei:1.6,r:0.3});
      addBox(g,w*0.4,16,3,-w*0.1,30,h/2+1.2,0,{mat:scrM()});
      break;}
    case 'sensor':{
      addCyl(g,8,10,8,0,11,0,0,{mat:frameM},12);
      addCyl(g,3,4,24,0,26,0,0,{mat:frameM},8);
      const sh=new THREE.Group(); sh.position.set(0,40,0); g.add(sh); dyn.sensorHead=sh;
      addCyl(sh,7,8,10,0,0,0,0,{mat:panelDark},12);
      const sm=dynMat(0x888888,0x4dff7a,0.2,{r:0.3}); addSph(sh,5.5,0,6,0,0,{mat:sm}); dyn.sensorMat=sm;
      addBox(sh,3,12,9,7,2,0,0,{mat:metalM});
      const tip=addCyl(sh,0.8,1.2,14,-5,10,0,0,{mat:metalM},6); tip.rotation.z=0.3;
      break;}
    case 'processor':{
      const hopM=mat(0x4a7a3c,{tex:texPanel,m:0.45,r:0.5});
      const hop=addCone(g,w*0.38,28,0,38,0,0,{mat:hopM},4); hop.rotation.x=Math.PI; hop.rotation.y=Math.PI/4;
      const rim=addMesh(g,new THREE.TorusGeometry(w*0.4,2.4,8,4),frameM,0,52,0); rim.rotation.x=Math.PI/2; rim.rotation.z=Math.PI/4;
      addBox(g,w*0.8,10,h*0.8,0,12,0,0,{mat:hopM});
      const spin=new THREE.Group(); spin.position.set(0,30,0); g.add(spin); dyn.spin=spin;
      addCyl(spin,3.4,3.4,26,0,-8,0,0,{mat:metalM},10);
      for(let i2=0;i2<3;i2++){
        const fl=addMesh(spin,new THREE.TorusGeometry(8.5,1.7,8,16),metalM,0,-2-i2*7,0); fl.rotation.x=Math.PI/2+i2*0.18;
      }
      addBox(g,14,26,14,w*0.34,20,h*0.22,0,{mat:frameM});
      for(let i2=0;i2<3;i2++)addSph(g,2.2,w*0.34-3+i2*3,30,h*0.22+7.5,0x4dff7a,{emissive:0x1d8c3a,ei:1.5,r:0.3});
      break;}
    default:{ // станции добычи и переработки
      const col=stationCols[kind]||0x66707f;
      addBox(g,w,32,h,0,23,0,col,{tex:texPanel,m:0.42,r:0.5});
      addBox(g,w*0.9,6,h*0.9,0,42,0,0,{mat:frameM});
      addBox(g,w+5,5,h+5,0,9,0,0,{mat:frameM});
      addBox(g,Math.min(w*0.46,24),12,2.5,-w*0.16,34,h/2+1,0,{mat:scrM()});
      addBox(g,w*0.7,3.5,2,0,14,h/2+1,0,{tex:texHazard,r:0.6});
      if(kind==='drill'||kind==='icedrill'){
        const cMain=kind==='icedrill'?0xa8d8f0:0xc7d2e4;
        for(const s of [-1,1]){const post=addBox(g,5,48,5,s*w/4,54,0,0x3a3428,{tex:texPanelDark,m:0.4,r:0.55}); post.rotation.z=s*0.3;}
        addBox(g,w*0.7,5,5,0,76,0,0x3a3428,{tex:texPanelDark,m:0.4,r:0.55});
        addBox(g,17,11,13,0,80,0,0,{mat:frameM});
        const mc=addCyl(g,4,4,10,0,80,8,0,{mat:metalM},10); mc.rotation.z=Math.PI/2;
        const bit=new THREE.Group(); bit.position.set(0,72,0); g.add(bit);
        addCyl(bit,4.5,4.5,38,0,-19,0,0x8a93a5,{m:0.8,r:0.3},10);
        for(let i2=0;i2<4;i2++){const fl=addMesh(bit,new THREE.TorusGeometry(7.5,1.7,8,14),metalM,0,-10-i2*8,0); fl.rotation.x=Math.PI/2;}
        const tip=addCone(bit,7,13,0,-43,0,cMain,{m:0.85,r:0.2},10); tip.rotation.x=Math.PI;
        dyn.bit=bit;
      }else if(kind==='separator'){
        const spin=new THREE.Group(); spin.position.set(0,54,0); g.add(spin);
        const tor=addMesh(spin,new THREE.TorusGeometry(19,6,10,22,Math.PI),mat(0xb83a3a,{emissive:0x5a1414,ei:0.8,m:0.5,r:0.4}),0,0,0);
        tor.rotation.x=0.3;
        addCyl(spin,7,7,10,0,0,0,0,{mat:metalM},12).rotation.x=Math.PI/2;
        for(let i2=0;i2<3;i2++){const sp=addBox(spin,3.4,3.4,20,0,0,0,0,{mat:metalM}); sp.rotation.z=i2*Math.PI/3;}
        dyn.spin=spin;
        addBox(g,5,20,5,-w/3,48,-h/5,0,{mat:frameM}); addBox(g,5,20,5,w/3,48,-h/5,0,{mat:frameM});
      }else if(kind==='extractor'){
        const mound=addRock(g,15,7,0,8,0,0x5d6a7a,{tex:texRock,bump:texRock,bumpScale:0.5}); mound.scale.set(1.5,0.45,1.2);
        addCone(g,10,36,-10,58,-6,0,{mat:crystalGlowMat},6);
        addCone(g,8,28,10,54,6,0,{mat:crystalGlowMat},6).rotation.z=-0.2;
        addCone(g,7,24,2,52,-10,0,{mat:crystalGlowMat},6).rotation.x=0.25;
      }else if(kind==='sandfilter'){
        const hop=addCone(g,20,24,0,54,0,0x9c8658,{tex:texPanel,m:0.35,r:0.6},12); hop.rotation.x=Math.PI;
        addCyl(g,13,15,30,-w/4,30,h/4,0x5a6a7d,{tex:texPanel,m:0.45,r:0.5},14);
        addCone(g,11,10,-w/4,48,h/4,0xe6cf9a,{r:0.9},12);
        const pp=addCyl(g,3,3,w/3.4,-w/8.5,46,h/8,0,{mat:metalM},10); pp.rotation.z=Math.PI/2.6;
      }else if(kind==='smelter'||kind==='glassSt'){
        addCyl(g,7,9,38,w/2-13,58,-h/4,0x2c211c,{m:0.4,r:0.6},10);
        const rim=addMesh(g,new THREE.TorusGeometry(7.4,1.7,8,16),frameM,w/2-13,77,-h/4); rim.rotation.x=Math.PI/2;
        addBox(g,20,17,3,-w*0.08,23,h/2+1,0x241a12,{r:0.7});
        addBox(g,13,2.2,2,-w*0.08,22,h/2+3,0xff9c42,{emissive:0xd85a1d,ei:1.7});
        const fl=makeGlow(30,0xff9c42,0.75); fl.position.set(w/2-13,80,-h/4); fl.visible=false; g.add(fl); dyn.flame=fl;
      }else if(kind==='compressor'){
        addBox(g,6,36,6,-(w/2-8),46,0,0,{mat:frameM}); addBox(g,6,36,6,(w/2-8),46,0,0,{mat:frameM});
        addBox(g,w*0.72,5,10,0,68,0,0,{mat:frameM});
        addBox(g,w*0.66,8,h*0.66,0,43,0,0,{mat:panelDark});
        const press=addBox(g,w*0.62,11,h*0.62,0,52,0,0x8a93a5,{m:0.7,r:0.35});
        addCyl(press,3,3,20,-w*0.18,14,0,0,{mat:metalM},10);
        addCyl(press,3,3,20,w*0.18,14,0,0,{mat:metalM},10);
        dyn.press=press;
      }else if(kind==='chem'){
        const cols2=[0x7a5ac9,0x4ac9b8];
        cols2.forEach((cc,idx)=>{
          const tx=idx===0?-w/5:w/5;
          const gl=addCyl(g,10,10,38,tx,58,0,cc,{transparent:true,opacity:0.5,emissive:cc,ei:0.35,r:0.15,env:0.9},14); gl.castShadow=false;
          addCyl(g,8.2,8.2,22,tx,50,0,cc,{emissive:cc,ei:0.5,r:0.3},12);
          addCyl(g,11,11,5,tx,78,0,0,{mat:frameM},14);
          addCyl(g,11,11,5,tx,40,0,0,{mat:frameM},14);
        });
        const pp=addCyl(g,2.8,2.8,w/2.4,0,80,0,0,{mat:metalM},10); pp.rotation.z=Math.PI/2;
      }else if(kind==='loom'){
        addBox(g,5,38,5,-(w/2-7),44,0,0x5a4636,{tex:texPanelDark,r:0.7}); addBox(g,5,38,5,(w/2-7),44,0,0x5a4636,{tex:texPanelDark,r:0.7});
        addBox(g,w-12,5,5,0,62,0,0x5a4636,{r:0.7}); addBox(g,w-12,4,5,0,34,0,0x5a4636,{r:0.7});
        for(let i2=0;i2<5;i2++)addBox(g,1.6,26,1.6,-w/3+i2*w/6,48,h/4,0xe8e2d2,{r:0.8});
        addBox(g,10,4,4,w*0.14,46,h/4+2,0xffd24d,{m:0.7,r:0.35});
        const roll=addCyl(g,4.5,4.5,w-18,0,36,-h/5,0x7aa2d9,{r:0.85},12); roll.rotation.z=Math.PI/2;
      }else if(kind==='assembler'){
        addCyl(g,9,12,12,-w/4,48,-h/4,0,{mat:frameM},14);
        addCyl(g,14,14,4,-w/4,56,-h/4,0,{mat:metalM},16);
        const arm=new THREE.Group(); arm.position.set(-w/4,58,-h/4); g.add(arm);
        addSph(arm,5.5,0,0,0,0,{mat:frameM});
        addBox(arm,28,5.5,5.5,12,3,0,0x9aa5b8,{m:0.75,r:0.3});
        addSph(arm,4.6,25,5,0,0xffd24d,{m:0.7,r:0.35});
        addBox(arm,5.5,17,5.5,25,-4,0,0xffd24d,{m:0.7,r:0.35});
        const g1=addCone(arm,2.2,8,25,-15,3,0,{mat:frameM},8); g1.rotation.x=Math.PI-0.3;
        const g2=addCone(arm,2.2,8,25,-15,-3,0,{mat:frameM},8); g2.rotation.x=Math.PI+0.3;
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
    const pm=dynMat(0xff5c5c,0xaa1111,1.2,{r:0.35});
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
  if(dyn.fan&&b.active)dyn.fan.rotation.z+=dt*11;
  if(dyn.sensorHead&&b.active)dyn.sensorHead.rotation.y+=dt*1.7;
  if(dyn.dishSpin)dyn.dishSpin.rotation.y+=dt*0.35;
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
  const bodyM=isGold?mat(0xd8b04a,{tex:texRock,bump:texRock,bumpScale:0.4,m:0.9,r:0.34,flat:true,env:1.1})
    :mat(bodyCol,{tex:texRock,bump:texRock,bumpScale:0.5,flat:true,r:0.92});
  const rockM=mat(rockCol,{tex:texRock,bump:texRock,bumpScale:0.6,flat:true,r:0.95});
  const crownM=isGold?mat(0xffd24d,{m:0.9,r:0.3,emissive:0x8a6414,ei:0.7}):crystalGlowMat;
  function rockSeg(parent,r,seed,x,y,z,sx,sy,sz,mm){
    const rk=addRock(parent,r,seed,x,y,z,0,{mat:mm||rockM}); rk.scale.set(sx,sy,sz); return rk;
  }
  for(const s of [-1,1]){
    const piv=limbPivot(body,11,26,10,-2,27,s*9,rockCol,{mat:rockM});
    rockSeg(piv,9,11+s,0,-8,0,0.95,1.25,0.95);
    rockSeg(piv,7.5,21+s,1,-19,0,0.9,1.1,0.9);
    rockSeg(piv,8,31+s,4,-25,0,1.25,0.5,1.05);
    if(s<0)dyn.legL=piv; else dyn.legR=piv;
  }
  rockSeg(body,16,5,0,26,0,1.15,0.55,0.95);
  rockSeg(body,23,3,-1,42,0,0.95,1.0,0.85,bodyM);
  rockSeg(body,19,4,5,50,0,0.9,0.85,0.95,bodyM);
  rockSeg(body,12,6,16,34,0,0.5,0.85,0.9);
  for(const s of [-1,1])rockSeg(body,10,8+s,13,53,s*9,0.8,0.7,0.9,bodyM);
  const sock=addMesh(body,new THREE.TorusGeometry(isBoss?13:10,2.6,8,20),rockM,19,46,0); sock.rotation.y=Math.PI/2;
  const coreMat=dynMat(isGold?0xffd24d:0x57c7ff,isGold?0xaa7714:0x2a9fd8,1.8,{r:0.25});
  const core=addMesh(body,GOCT(isBoss?11:8.5),coreMat,21,46,0); core.rotation.z=0.4; dyn.coreMat=coreMat;
  for(const s of [-1,1]){
    const piv=limbPivot(body,11,32,11,4,53,s*20,bodyCol,{mat:bodyM});
    rockSeg(piv,12,13+s,0,-1,0,1,0.85,1,bodyM);
    rockSeg(piv,9.5,15+s,0,-11,0,0.9,1.35,0.9,bodyM);
    rockSeg(piv,7,17+s,1,-21,0,0.95,0.95,0.95);
    rockSeg(piv,10.5,19+s,2,-27,0,1,1.1,1,bodyM);
    rockSeg(piv,10,23+s,3,-34,0,1.15,0.85,1.15);
    if(s<0)dyn.armL=piv; else dyn.armR=piv;
    const sp=addCone(body,5,19,2,64,s*21,0,{mat:crownM},5); sp.rotation.x=-s*0.7;
  }
  const head=new THREE.Group(); head.position.set(6,68,0); body.add(head);
  rockSeg(head,14,9,0,0,0,1.05,0.9,0.95,bodyM);
  const brow=addBox(head,10,5,23,9,4.5,0,0,{mat:rockM}); brow.rotation.z=-0.14;
  rockSeg(head,9,10,6,-8,0,1,0.55,0.9);
  for(const s of [-1,1])rockSeg(head,6,11+s,5,-3,s*9.5,0.8,0.8,0.8);
  const eyeMat=mat(0xff5c5c,{emissive:0xdd2222,ei:2,r:0.3});
  addSph(head,2.8,12,1,-5.5,0,{mat:eyeMat}); addSph(head,2.8,12,1,5.5,0,{mat:eyeMat});
  if(isBoss||isGold){
    const n=isBoss?5:4;
    for(let qi=0;qi<n;qi++){
      const off=(qi-(n-1)/2)*6;
      const c=addCone(head,4.4,17,-2,13,off,0,{mat:crownM},5);
      c.rotation.z=-0.25; c.rotation.x=-off*0.045;
    }
  }
  if(isBoss){
    for(let qi=0;qi<3;qi++){const c=addCone(body,6.5,30,-16,56+qi*2,-14+qi*14,0,{mat:crownM},5); c.rotation.z=0.75;}
  }else if(!isGold){
    for(let qi=0;qi<2;qi++){const c=addCone(body,4.5,18,-15,54+qi*3,-8+qi*16,0,{mat:crownM},5); c.rotation.z=0.7;}
  }
  return dyn;
}
function buildCrabBody(m){
  const body=new THREE.Group(); const dyn={bodyG:body};
  const hiddenG=new THREE.Group(); body.add(hiddenG);
  const r1=addRock(hiddenG,16,3,0,10,0,0x8a8172,{tex:texRock,bump:texRock,bumpScale:0.6}); r1.scale.set(1.3,0.7,1.1); r1.rotation.y=1;
  const r2=addRock(hiddenG,10,4,9,15,-5,0x9a8f7a,{tex:texRock,bump:texRock,bumpScale:0.6}); r2.scale.set(0.9,0.5,0.8); r2.rotation.y=3;
  const activeG=new THREE.Group(); body.add(activeG);
  const bg=new THREE.Group(); activeG.add(bg); dyn.crabBody=bg;
  const shellM=mat(0xa5937a,{tex:texRock,bump:texRock,bumpScale:0.5,r:0.85});
  const darkM=mat(0x6a6050,{tex:texRock,r:0.9});
  const under=addSph(bg,15,0,9,0,0,{mat:darkM}); under.scale.set(1.25,0.5,1.0);
  const shell=addSph(bg,17,0,13,0,0,{mat:shellM}); shell.scale.set(1.28,0.58,1.05);
  const top=addSph(bg,12,-2,18,0,0,{mat:shellM}); top.scale.set(1.1,0.45,0.9);
  for(let qi=0;qi<10;qi++){
    const a=qi/10*Math.PI*2;
    const spike=addCone(bg,2.2,7,Math.cos(a)*20,10,Math.sin(a)*16.5,0,{mat:darkM},5);
    spike.rotation.z=-Math.cos(a)*0.8; spike.rotation.x=Math.sin(a)*0.8;
  }
  const ridge1=addBox(bg,3,2.4,25,4,21.5,0,0,{mat:darkM}); ridge1.rotation.z=0.1;
  const ridge2=addBox(bg,3,2.4,23,-7,21,0,0,{mat:darkM}); ridge2.rotation.z=-0.08;
  for(const s of [-1,1]){
    const stalk=addCyl(bg,1.7,2.1,10,18,22,s*6,0,{mat:darkM},7); stalk.rotation.z=-0.55;
    addSph(bg,3.4,21.5,26.5,s*6,0xff6a5c,{emissive:0xdd2222,ei:1.2,r:0.25});
    addSph(bg,1.4,24,27,s*6,0x14181f,{r:0.15,m:0.3});
    const claw=new THREE.Group(); claw.position.set(18,12,s*15); bg.add(claw);
    const armSeg=addCyl(claw,4,4.6,13,6,0,0,0,{mat:darkM},9); armSeg.rotation.z=Math.PI/2;
    addSph(claw,5,12,1,0,0,{mat:darkM});
    const palm=addSph(claw,9,19,2,0,0,{mat:shellM}); palm.scale.set(1.35,0.85,0.85);
    const f1=addCone(claw,4.5,15,29,0,0,0,{mat:shellM},7); f1.rotation.z=-Math.PI/2+0.15;
    const f1t=addCone(claw,3,10,37,-2.5,0,0,{mat:darkM},6); f1t.rotation.z=-Math.PI/2-0.45;
    const fing=new THREE.Group(); fing.position.set(24,6.5,0); claw.add(fing);
    const f2=addCone(fing,3.8,13,5,2,0,0,{mat:shellM},7); f2.rotation.z=-Math.PI/2+0.55;
    if(s<0)dyn.clawL=claw; else dyn.clawR=claw;
    for(let li=0;li<3;li++){
      const lx=8-li*11;
      const seg1=addCyl(bg,2.6,3,18,lx,6,s*22,0,{mat:darkM},8); seg1.rotation.x=s*0.95;
      addSph(bg,3.2,lx,2.5,s*29,0,{mat:darkM});
      const seg2=addCyl(bg,2.1,2.5,13,lx-2,3.4,s*31.5,0,{mat:shellM},8); seg2.rotation.x=s*0.3; seg2.rotation.z=0.3;
      const foot=addCone(bg,1.8,7,lx-4,1,s*33,0,{mat:darkM},6); foot.rotation.x=Math.PI;
    }
    const ant=addCyl(bg,0.9,1.2,11,17,15,s*4,0,{mat:darkM},6); ant.rotation.z=-1.05;
    addSph(bg,1.5,22.5,17.5,s*4,0,{mat:shellM});
  }
  addBox(bg,4,3,10,19,7,0,0x2c2118,{r:0.8});
  dyn.hiddenG=hiddenG; dyn.activeG=activeG;
  return dyn;
}
function buildEagleBody(m){
  const body=new THREE.Group(); const dyn={bodyG:body};
  const hullM=mat(0xb9c2d4,{tex:texPanel,m:0.6,r:0.32});
  const darkM=mat(0x39415a,{tex:texPanelDark,m:0.55,r:0.45});
  const wingM=mat(0xaeb6c6,{tex:texPanel,m:0.65,r:0.3});
  const tipM=mat(0x5b6577,{m:0.6,r:0.4});
  const torso=addCap(body,8.5,19,0,0,0,0,{mat:hullM}); torso.rotation.z=Math.PI/2;
  const chest=addCyl(body,6,7.5,10,11,-1,0,0,{mat:darkM},12); chest.rotation.z=Math.PI/2;
  addSph(body,3.4,15.5,-1,0,0xff9c42,{emissive:0xd85a1d,ei:1.8,r:0.4});
  const head=new THREE.Group(); head.position.set(17,3,0); body.add(head);
  const skull=addSph(head,7.5,0,0,0,0xdfe6f2,{tex:texPanel,m:0.5,r:0.35}); skull.scale.set(1.15,0.95,0.95);
  const crest=addBox(head,13,2,3,-4,6.5,0,0,{mat:darkM}); crest.rotation.z=0.35;
  const beakG=new THREE.Group(); beakG.position.set(6,0,0); beakG.rotation.z=-0.28; head.add(beakG);
  const beak=addCone(beakG,3.8,14,6,-1,0,0xffd24d,{m:0.5,r:0.35},8); beak.rotation.z=-Math.PI/2;
  const hook=addCone(beakG,2.1,7.5,12.5,-4.5,0,0xe07f13,{m:0.5,r:0.35},8); hook.rotation.x=Math.PI;
  const lowB=addCone(beakG,2.6,9,4,-3.6,0,0xb8862a,{m:0.5,r:0.4},8); lowB.rotation.z=-Math.PI/2+0.25;
  const eyeM=mat(0xffb03a,{emissive:0xdd7714,ei:1.8,r:0.3});
  for(const s of [-1,1]){
    addSph(head,2.4,4.5,1.8,s*5.2,0,{mat:eyeM});
    const brow=addBox(head,6,1.8,3,4,4.4,s*5,0,{mat:darkM}); brow.rotation.x=s*0.35; brow.rotation.z=-0.2;
  }
  for(const s of [-1,1]){
    const piv=new THREE.Group(); piv.position.set(0,4,s*6); body.add(piv);
    const arm=addCyl(piv,2.6,3,20,0,0,s*10,0,{mat:darkM},8); arm.rotation.x=Math.PI/2;
    addBox(piv,21,2,20,-2,0,s*19,0,{mat:wingM});
    const outer=new THREE.Group(); outer.position.set(-2,0,s*29); outer.rotation.y=s*0.38; piv.add(outer);
    addBox(outer,17,1.7,22,0,0,s*11,0,{mat:wingM});
    for(let fi=0;fi<3;fi++){
      const fth=addBox(outer,12,1.3,5,-4-fi*1.5,-0.2,s*(20+fi*1.4),0,{mat:tipM});
      fth.rotation.y=s*(0.16+fi*0.17);
    }
    addSph(piv,3.2,-9,0,s*5,0xff9c42,{emissive:0xd85a1d,ei:1.2,r:0.4});
    if(s<0)dyn.wingL=piv; else dyn.wingR=piv;
  }
  const tail=new THREE.Group(); tail.position.set(-19,0,0); body.add(tail);
  for(let ti=-1;ti<=1;ti++){
    const tp=addBox(tail,15,1.6,6.5,-6,0,ti*5.5,0,{mat:ti===0?wingM:tipM});
    tp.rotation.y=ti*0.3;
  }
  for(const s of [-1,1]){
    const lg=new THREE.Group(); lg.position.set(2,-8,s*4); body.add(lg);
    const limb=addCyl(lg,1.6,2,9,0,-3,0,0,{mat:darkM},7); limb.rotation.z=0.4;
    for(let ci=-1;ci<=1;ci++){
      const toe=addCone(lg,1.3,6.5,4.5,-8,ci*2.6,0,{mat:darkM},6);
      toe.rotation.z=-Math.PI/2-0.55; toe.rotation.y=ci*0.3;
    }
  }
  return dyn;
}
let sharkGeo=null, sharkFinGeo=null, sharkTailGeo=null;
function getSharkGeos(){
  if(sharkGeo)return;
  const prof=[[0.5,0],[3.6,16],[7,34],[9.6,56],[11,80],[10.6,104],[8.8,126],[6,146],[3.2,162],[0.8,172]];
  const pts=prof.map(pr2=>new THREE.Vector2(pr2[0],pr2[1]));
  sharkGeo=new THREE.LatheGeometry(pts,18);
  sharkGeo.rotateZ(Math.PI/2);
  sharkGeo.translate(58,0,0);
  const ds=new THREE.Shape();
  ds.moveTo(16,0); ds.quadraticCurveTo(4,13,-4,17); ds.quadraticCurveTo(-10,7,-14,0); ds.closePath();
  sharkFinGeo=new THREE.ExtrudeGeometry(ds,{depth:2.2,bevelEnabled:true,bevelThickness:0.7,bevelSize:0.7,bevelSegments:1});
  const ts2=new THREE.Shape();
  ts2.moveTo(4,0); ts2.quadraticCurveTo(-12,15,-25,21); ts2.quadraticCurveTo(-13,6,-5,1);
  ts2.lineTo(-5,-1); ts2.quadraticCurveTo(-13,-6,-23,-16); ts2.quadraticCurveTo(-10,-6,4,0);
  sharkTailGeo=new THREE.ExtrudeGeometry(ts2,{depth:2,bevelEnabled:true,bevelThickness:0.6,bevelSize:0.6,bevelSegments:1});
}
function buildSharkBody(m){
  getSharkGeos();
  const body=new THREE.Group(); const dyn={bodyG:body};
  const bg=new THREE.Group(); body.add(bg); dyn.sharkBody=bg; bg.scale.setScalar(0.62);
  const skinM=mat(0xbfa77e,{tex:texRock,bump:texRock,bumpScale:0.25,r:0.5,m:0.1,env:0.85});
  const finM=mat(0xa8905e,{tex:texRock,r:0.6});
  const main=new THREE.Mesh(sharkGeo,skinM); main.position.y=14; main.castShadow=true; main.receiveShadow=true; bg.add(main);
  const dorsal=new THREE.Mesh(sharkFinGeo,finM); dorsal.position.set(8,21,-1.1); dorsal.castShadow=true; bg.add(dorsal);
  const tail=new THREE.Group(); tail.position.set(-106,14,0); bg.add(tail); dyn.tail=tail;
  const tf=new THREE.Mesh(sharkTailGeo,finM); tf.position.z=-1; tf.castShadow=true; tail.add(tf);
  const mouth=addMesh(bg,new THREE.TorusGeometry(6.5,1.7,8,16,Math.PI*0.95),mat(0x3a2e22,{r:0.7}),47,8,0);
  mouth.rotation.set(0,Math.PI/2,Math.PI*1.02);
  const toothM=mat(0xffffff,{r:0.25,m:0.1});
  for(let i2=-2;i2<=2;i2++){
    const th=addCone(bg,1.3,4.5,53-Math.abs(i2)*2.4,7,i2*3.4,0,{mat:toothM},5); th.rotation.x=Math.PI;
  }
  for(const s of [-1,1]){
    addSph(bg,2.6,36,17.5,s*8.4,0x101319,{r:0.12,m:0.3,env:1.2});
    for(let gi=0;gi<3;gi++){
      const gl2=addBox(bg,1.6,9,1.2,26-gi*4.5,14,s*(9.6-gi*0.6),0x6a5a44,{r:0.8});
      gl2.rotation.z=0.35; gl2.rotation.y=s*0.4;
    }
    const fin=addCone(bg,7,21,8,5,s*17,0,{mat:finM},7);
    fin.scale.set(1,1,0.28); fin.rotation.x=s*2.3; fin.rotation.z=0.5;
  }
  return dyn;
}
function buildNightBody(m){
  const body=new THREE.Group(); const dyn={bodyG:body};
  const skinM=mat(0x7b5cff,{emissive:0x2a147a,ei:0.55,r:0.55,m:0.15});
  const darkM=mat(0x4a34b8,{emissive:0x1a0c52,ei:0.5,r:0.6});
  const chest=addCap(body,8.5,11,-3,1,0,0,{mat:skinM}); chest.rotation.z=Math.PI/2;
  const hips=addSph(body,8,-13,0,0,0,{mat:darkM}); hips.scale.set(1.1,0.8,0.85);
  const head=new THREE.Group(); head.position.set(10,4,0); body.add(head);
  const skull=addSph(head,7,0,0,0,0,{mat:skinM}); skull.scale.set(1.25,0.85,0.9);
  const snout=addCone(head,4.6,11,8,-2,0,0,{mat:darkM},7); snout.rotation.z=-Math.PI/2; snout.scale.z=0.8;
  const jaw=addBox(head,10,2.4,6,5,-5.5,0,0,{mat:darkM}); jaw.rotation.z=0.12;
  const eyeM=mat(0xffe27a,{emissive:0xcc9914,ei:2,r:0.3});
  const toothM=mat(0xe8e2ff,{r:0.3});
  for(const s of [-1,1]){
    addSph(head,1.9,6,1.6,s*3.4,0,{mat:eyeM});
    addSph(head,1.3,7.6,-0.8,s*4.4,0,{mat:eyeM});
    const horn=addCone(head,2.2,11,-5,5,s*4.4,0,{mat:darkM},6); horn.rotation.z=0.9; horn.rotation.x=-s*0.35;
    const ear=addCone(head,2.6,8,-3,5,s*6,0,{mat:skinM},5); ear.rotation.x=-s*0.5; ear.rotation.z=0.45;
  }
  for(let i2=-1;i2<=1;i2++){const th=addCone(head,0.9,3.4,11,-3.4,i2*2.6,0,{mat:toothM},4); th.rotation.x=Math.PI;}
  for(let i2=0;i2<5;i2++){
    const sp=addCone(body,2.4-(i2>2?0.5:0),9-i2*0.8,6-i2*5,9-Math.abs(i2-1)*0.6,0,0,{mat:darkM},5);
    sp.rotation.z=0.55;
  }
  for(const s of [-1,1])for(const fx of [6,-12]){
    const lg=new THREE.Group(); lg.position.set(fx,-5,s*6); body.add(lg);
    addBox(lg,3.2,11,3.2,0,-4,0,0,{mat:darkM});
    const lo=addBox(lg,2.5,10,2.5,1.5,-11,s*1.5,0,{mat:darkM}); lo.rotation.x=-s*0.3; lo.rotation.z=-0.35;
    for(let ci=0;ci<3;ci++){const cl=addCone(lg,0.9,3.6,4,-15.5,s*1.5+(ci-1)*1.6,0,{mat:toothM},4); cl.rotation.z=-Math.PI/2-0.5;}
  }
  const wingShape=new THREE.Shape();
  wingShape.moveTo(6,0); wingShape.quadraticCurveTo(2,9,-6,15); wingShape.quadraticCurveTo(-14,11,-20,5);
  wingShape.quadraticCurveTo(-13,1,-8,-2); wingShape.quadraticCurveTo(-2,-4,6,0);
  const wingGeo=new THREE.ShapeGeometry(wingShape,6);
  wingGeo.rotateX(Math.PI/2);
  const wingM2=mat(0x8d76ff,{transparent:true,opacity:0.9,side:THREE.DoubleSide,emissive:0x2a147a,ei:0.7,r:0.6});
  for(const s of [-1,1]){
    const piv=new THREE.Group(); piv.position.set(-2,7,s*5); body.add(piv);
    const wm=new THREE.Mesh(wingGeo,wingM2); wm.scale.z=s; wm.castShadow=true; piv.add(wm);
    const strut=addCyl(piv,1.1,1.5,19,-1,1.2,s*8,0,{mat:darkM},6); strut.rotation.x=Math.PI/2-s*0.4;
    if(s<0)dyn.wingL=piv; else dyn.wingR=piv;
  }
  const tail=new THREE.Group(); tail.position.set(-18,1,0); body.add(tail); dyn.tail=tail;
  let par=tail;
  for(let i2=0;i2<3;i2++){
    const seg=new THREE.Group(); seg.position.set(i2===0?0:-9,0,0); par.add(seg);
    const sm2=addCone(seg,3.6-i2*0.9,11,-5,0,0,0,{mat:darkM},6); sm2.rotation.z=Math.PI/2;
    if(i2===2){const tip=addCone(seg,2.6,8,-12,1,0,0x8d76ff,{emissive:0x2a147a,ei:0.8,r:0.5},5); tip.rotation.z=Math.PI/2-0.6;}
    par=seg;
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
  const m=new THREE.MeshStandardMaterial({
    color:color, map:o.tex||null, bumpMap:o.bump||null,
    emissive:o.emissive||0x000000, emissiveIntensity:o.ei===undefined?1:o.ei,
    roughness:o.r===undefined?0.55:o.r, metalness:o.m||0,
    transparent:!!o.transparent, opacity:o.opacity===undefined?1:o.opacity,
    envMapIntensity:o.env===undefined?0.7:o.env,
  });
  if(o.emap&&o.tex){m.emissiveMap=o.tex;m.emissive.setHex(0xffffff);}
  playerMats.push(m); return m;
}
let playerGroup=null,playerDyn=null,playerShadow=null,droneGroup=null;
function buildWeaponGroups(hand,dyn){
  const gun=pMat(0xb9c2d4,{tex:texPanel,r:0.35,m:0.7});
  const dark=pMat(0x333b4f,{tex:texPanelDark,r:0.45,m:0.6});
  const gold=pMat(0xffd24d,{r:0.35,m:0.8,emissive:0x8a6414,ei:0.4});
  const pur=pMat(0x8a5cff,{emissive:0x5a2ae0,ei:1.7,r:0.3});
  const purD=pMat(0x4a2b7a,{r:0.45,m:0.4});
  const blade=pMat(0xd6f2ff,{r:0.15,m:0.9,emissive:0x2a9fd8,ei:0.9,env:1.1});
  const cyan=pMat(0x57c7ff,{emissive:0x2a9fd8,ei:1.8,r:0.3});
  const wood=pMat(0x7a4a26,{tex:texPanelDark,r:0.8});
  const metal=pMat(0x9aa5b8,{r:0.28,m:0.85});
  function wg(mzx,mzy){
    const w=new THREE.Group(); hand.add(w);
    const mz=makeGlow(22,0xffe27a,0.95); mz.position.set(mzx,mzy,0); mz.visible=false; w.add(mz);
    dyn.muzzles.push(mz); return w;
  }
  { // бластер
    const w=wg(26,0.6);
    addBox(w,18,7,7,9,0,0,0,{mat:gun});
    addBox(w,11,2.4,3,7,4.6,0,0,{mat:dark});
    const bar=addCyl(w,2.1,2.1,9,21,0.6,0,0,{mat:dark},10); bar.rotation.z=Math.PI/2;
    addBox(w,4.5,4.5,4.5,24.5,0.6,0,0,{mat:gun});
    const cell=addCyl(w,3,3,6,5,0,0,0,{mat:cyan},12); cell.rotation.x=Math.PI/2;
    const grip=addBox(w,4.5,9,5,1,-6,0,0,{mat:dark}); grip.rotation.z=0.32;
    const mag=addBox(w,5,8,4.5,11,-6.5,0,0,{mat:gun}); mag.rotation.z=0.12;
    addBox(w,2,3,2,19,4.6,0,0,{mat:gold});
    addBox(w,12,1.4,0.8,9,1.8,3.6,0,{mat:cyan}); addBox(w,12,1.4,0.8,9,1.8,-3.6,0,{mat:cyan});
    dyn.weaponGroups.blaster=w;
  }
  { // револьвер
    const w=wg(33,3);
    addBox(w,19,7.5,6,10,1,0,0,{mat:gun});
    addBox(w,17,4.2,4.2,23,3,0,0,{mat:dark});
    addBox(w,17,1.2,1.6,23,5.7,0,0,{mat:gun});
    addBox(w,1.6,3,1.6,30,6.6,0,0,{mat:gold});
    const drum=addCyl(w,4.6,4.6,5.5,11,0.5,0,0,{mat:metal},14); drum.rotation.x=Math.PI/2;
    for(let ci=0;ci<6;ci++){
      const a=ci*Math.PI/3;
      const ch=addCyl(w,1.15,1.15,6.2,11+Math.cos(a)*2.7,0.5+Math.sin(a)*2.7,0,0,{mat:dark},8); ch.rotation.x=Math.PI/2;
    }
    const pin=addCyl(w,1.3,1.3,7,11,0.5,0,0,{mat:gold},8); pin.rotation.x=Math.PI/2;
    const grip=addBox(w,5,11,5.5,0,-6,0,0,{mat:wood}); grip.rotation.z=0.38;
    addSph(w,2.6,-3.5,-11.5,0,0,{mat:gold});
    const ham=addBox(w,3,4.5,2.4,-1.5,5.5,0,0,{mat:dark}); ham.rotation.z=-0.5;
    dyn.weaponGroups.revolver=w;
  }
  { // гравипушка
    const w=wg(34,1);
    addBox(w,26,12,11,12,0,0,0,{mat:dark});
    addBox(w,14,4,8,8,7.5,0,0,{mat:purD});
    addSph(w,6.5,25,1,0,0,{mat:pur});
    const r1=addMesh(w,new THREE.TorusGeometry(8.4,1.3,10,22),metal,25,1,0); r1.rotation.y=Math.PI/2;
    const r2=addMesh(w,new THREE.TorusGeometry(8.4,1.1,10,22),gold,25,1,0); r2.rotation.y=Math.PI/2; r2.rotation.x=0.6;
    const pr1=addCone(w,2,12,33,1,5.5,0,{mat:metal},7); pr1.rotation.z=-Math.PI/2;
    const pr2=addCone(w,2,12,33,1,-5.5,0,{mat:metal},7); pr2.rotation.z=-Math.PI/2;
    const pr3=addCone(w,2,12,33,6.5,0,0,{mat:metal},7); pr3.rotation.z=-Math.PI/2;
    for(const sz of [-1,1]){
      const tk=addCyl(w,3.4,3.4,12,6,2,sz*7,0,{mat:purD},10); tk.rotation.z=Math.PI/2;
      addBox(w,16,2,1,12,-2.5,sz*5.8,0,{mat:pur});
    }
    const grip=addBox(w,5,10,6,2,-9.5,0,0,{mat:dark}); grip.rotation.z=0.25;
    dyn.weaponGroups.gravgun=w;
  }
  { // катана
    const w=wg(50,1);
    const hd=addCyl(w,2.2,2.2,11,5,0,0,0,{mat:pMat(0x2c2f3a,{r:0.8})},10); hd.rotation.z=Math.PI/2;
    for(const wx of [2,5,8]){const wr=addMesh(w,new THREE.TorusGeometry(2.5,0.7,8,12),gold,wx,0,0); wr.rotation.y=Math.PI/2;}
    addSph(w,2.6,-0.5,0,0,0,{mat:gold});
    const gd=addCyl(w,5.5,5.5,1.3,11,0,0,0,{mat:gold},16); gd.rotation.z=Math.PI/2;
    addBox(w,34,1.1,4.4,29,0.6,0,0,{mat:blade});
    const tip=addCone(w,2.2,8,48.5,1.1,0,0,{mat:blade},8); tip.rotation.z=-Math.PI/2+0.05; tip.scale.z=0.22;
    addBox(w,32,0.5,0.9,29,0.6,2.35,0,{mat:cyan});
    addBox(w,32,0.6,0.8,29,0.6,-2.25,0,{mat:dark});
    dyn.weaponGroups.katana=w;
  }
  { // акустическая пушка
    const w=wg(30,0);
    const bd=addCyl(w,7,7,12,8,0,0,0,{mat:dark},14); bd.rotation.z=Math.PI/2;
    addSph(w,5.5,1.5,0,0,0,{mat:gun});
    const bell=addCone(w,10.5,11,19,0,0,0,{mat:gun},16); bell.rotation.z=Math.PI/2;
    const r1=addMesh(w,new THREE.TorusGeometry(7.6,1.2,10,20),gold,25,0,0); r1.rotation.y=Math.PI/2;
    const r2=addMesh(w,new THREE.TorusGeometry(5.6,1.1,10,18),gold,29.5,0,0); r2.rotation.y=Math.PI/2;
    addSph(w,3.4,27,0,0,0,{mat:cyan});
    for(const sz of [-1,1])for(let vi=0;vi<3;vi++)addBox(w,2,5,1,5+vi*3.4,0,sz*7.1,0,{mat:dark});
    const grip=addBox(w,4.5,9,5,6,-8.5,0,0,{mat:dark}); grip.rotation.z=0.3;
    dyn.weaponGroups.acoustic=w;
  }
  { // голопроектор
    const w=wg(19,4);
    addBox(w,13,9,9,7,0,0,0,{mat:gun});
    addCyl(w,6,6.5,3,14,0.5,0,0,{mat:dark},14);
    const lens=pMat(0x9dccff,{emissive:0x4dd7ff,ei:2,transparent:true,opacity:0.92,r:0.15,env:1.2});
    addSph(w,5.5,14,4,0,0,{mat:lens});
    const ring=addMesh(w,new THREE.TorusGeometry(6.3,1.2,10,20),dark,14,4,0); ring.rotation.x=Math.PI/2;
    for(const sz of [-1,1]){
      const fin=addBox(w,10,3,1.2,-1,6.5,sz*4,0,{mat:dark}); fin.rotation.z=0.5; fin.rotation.y=-sz*0.3;
    }
    const ant=addCyl(w,0.7,1,10,0,8,-3,0,{mat:metal},6); ant.rotation.z=0.4;
    addSph(w,1.6,-2,12.5,-3,0xff5cc8,{emissive:0xcc2a9c,ei:1.6,r:0.3});
    const grip=addBox(w,4.5,8,5,4,-7,0,0,{mat:dark}); grip.rotation.z=0.25;
    dyn.weaponGroups.holo=w;
  }
}
function buildDrone(){
  const g=new THREE.Group(); const dyn={rotors:[]};
  const hullM=mat(0xc7d2e4,{tex:texPanel,m:0.55,r:0.35});
  const darkM=mat(0x39415a,{tex:texPanelDark,m:0.5,r:0.5});
  const orgM=mat(0xe07f13,{m:0.35,r:0.5});
  const body=addCap(g,7,13,0,0,0,0,{mat:hullM}); body.rotation.z=Math.PI/2;
  const belly=addSph(g,6,0,-4,0,0,{mat:darkM}); belly.scale.set(1.2,0.7,1);
  const eyeRim=addCyl(g,4.6,5.2,4,13.5,0,0,0,{mat:darkM},14); eyeRim.rotation.z=Math.PI/2;
  addSph(g,3.4,15.8,0,0,0x57c7ff,{emissive:0x2a9fd8,ei:2.2,r:0.15,env:1.2});
  addBox(g,16,3,15,0,6.8,0,0,{mat:orgM});
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const arm=addBox(g,4,3,15,sx*9,3,sz*10,0,{mat:darkM}); arm.rotation.y=-sx*sz*0.6;
    addCyl(g,3,3.6,5,sx*13,4,sz*14,0,{mat:orgM},10);
    const rot=new THREE.Group(); rot.position.set(sx*13,7.5,sz*14); g.add(rot);
    addBox(rot,19,1.1,3.6,0,0,0,0x222831,{r:0.5});
    addBox(rot,3.6,1.1,19,0,0,0,0x222831,{r:0.5});
    dyn.rotors.push(rot);
  }
  for(const sz of [-1,1]){
    const skid=addCyl(g,1.4,1.4,20,0,-10,sz*7,0,{mat:darkM},8); skid.rotation.z=Math.PI/2;
    addBox(g,3,6,3,-7,-7,sz*7,0,{mat:darkM}); addBox(g,3,6,3,7,-7,sz*7,0,{mat:darkM});
  }
  addSph(g,3.2,4,-7.5,0,0x14181f,{r:0.15,m:0.4,env:1});
  const ant=addCyl(g,0.7,1,11,-9,7,0,0,{mat:darkM},6); ant.rotation.z=0.5;
  const gl=makeGlow(26,0x57c7ff,0.5); gl.position.y=-12; g.add(gl);
  g.userData.dyn=dyn;
  return g;
}
function buildPlayer(){
  const g=new THREE.Group(); const dyn={weaponGroups:{},muzzles:[]};
  const suit=pMat(0xeef2f8,{tex:texPanel,r:0.5,m:0.15});
  const suitD=pMat(0x46506a,{tex:texPanelDark,r:0.6,m:0.3});
  const orange=pMat(0xe07f13,{r:0.5,m:0.2});
  const rubber=pMat(0x22262f,{r:0.9});
  const metal=pMat(0x9aa5b8,{r:0.3,m:0.85});
  const gold=pMat(0xffd24d,{r:0.35,m:0.8,emissive:0x8a6414,ei:0.35});
  // ноги: бедро + колено + голень + ботинок
  for(const s of [-1,1]){
    const piv=limbPivot(g,9,24,9,-2,27,s*7,0,{mat:suitD});
    addCap(piv,5.6,9,0,-7,0,0,{mat:suit});
    addSph(piv,5,1,-15,0,0,{mat:suitD});
    addBox(piv,3,7,8,4.5,-15,0,0,{mat:orange});
    addCap(piv,4.8,8,1,-20,0,0,{mat:suit});
    addBox(piv,13,6.5,9.5,3,-23.5,0,0,{mat:rubber});
    addBox(piv,5,5,9,8.5,-24,0,0,{mat:suitD});
    if(s<0)dyn.legL=piv; else dyn.legR=piv;
  }
  // таз, ремень, торс
  addBox(g,19,11,23,0,31,0,0,{mat:suitD});
  addBox(g,20,4.5,24,0,36.5,0,0,{mat:rubber});
  for(const pz of [-7,0,7])addBox(g,4,6,5.5,10.2,34.5,pz,0,{mat:suitD});
  const torso=addCap(g,11,15,0,45,0,0,{mat:suit}); torso.scale.set(0.95,1,1.12);
  addBox(g,7,12,18,8,40,0,0,{mat:suitD});
  const chest=addBox(g,8,16,24,7,49,0,0,{mat:suit}); chest.rotation.z=0.04;
  addBox(g,8.5,4,24.5,7,55.5,0,0,{mat:orange});
  // нагрудный блок управления
  addBox(g,5,11,15,13.5,47,0,0,{mat:pMat(0x222831,{tex:texPanelDark,r:0.5,m:0.4})});
  const scr=pMat(0x061208,{tex:texScreenCyan,emap:true,ei:1.2,r:0.35});
  addBox(g,1.6,7,10.5,16.4,48,0,0,{mat:scr});
  const dotCols=[0x57c7ff,0x4dff7a,0xffd24d];
  dotCols.forEach((dc,di)=>{
    addSph(g,1.3,16.4,43.6,-4+di*4,dc,{emissive:dc,ei:1.8,r:0.3,mat:pMat(dc,{emissive:dc,ei:1.8,r:0.3})});
  });
  // рюкзак с баллонами
  const pack=new THREE.Group(); pack.position.set(-12,46,0); g.add(pack);
  addBox(pack,9,25,21,0,0,0,0,{mat:suitD});
  for(const tz of [-6,6]){
    addCyl(pack,4,4,19,-4.5,0,tz,0,{mat:metal},12);
    addSph(pack,4,-4.5,9.5,tz,0,{mat:metal}); addSph(pack,4,-4.5,-9.5,tz,0,{mat:metal});
    addCyl(pack,1.4,1.4,4,-4.5,12.5,tz,0,{mat:orange},8);
  }
  const pant=addCyl(pack,0.7,1,15,-2,18,7,0,{mat:metal},6); pant.rotation.z=0.15;
  addSph(pack,1.7,-4.2,25.5,7,0,{mat:pMat(0xff5c5c,{emissive:0xdd2222,ei:1.8,r:0.3})});
  // левая рука (свободная, качается при ходьбе)
  dyn.armL=limbPivot(g,8,24,8,2,52,15,0,{mat:suit});
  addSph(dyn.armL,5.5,0,0,0,0,{mat:suit});
  addCap(dyn.armL,4.7,10,0,-8,0,0,{mat:suit});
  addSph(dyn.armL,4.3,0,-16,0,0,{mat:suitD});
  const foreL=addCap(dyn.armL,4.1,9,1.5,-21,0,0,{mat:suitD}); foreL.rotation.z=-0.3;
  const cuffL=addCyl(dyn.armL,4.6,4.6,4,0.8,-18,0,0,{mat:orange},10); cuffL.rotation.z=-0.3;
  addSph(dyn.armL,4.6,3,-26.5,0,0,{mat:rubber});
  // правая рука с оружием
  const armR=new THREE.Group(); armR.position.set(3,52,-15); g.add(armR); dyn.armR=armR;
  addSph(armR,5.5,0,0,0,0,{mat:suit});
  const upR=addCap(armR,4.7,9,8,0,0,0,{mat:suit}); upR.rotation.z=Math.PI/2;
  addSph(armR,4.3,15,0,0,0,{mat:suitD});
  const foreR=addCap(armR,4.1,7,20,0,0,0,{mat:suitD}); foreR.rotation.z=Math.PI/2;
  const cuffR=addCyl(armR,4.5,4.5,3.5,24.5,0,0,0,{mat:orange},10); cuffR.rotation.z=Math.PI/2;
  addSph(armR,4.4,27.5,0,0,0,{mat:rubber});
  const hand=new THREE.Group(); hand.position.set(29,0,0); armR.add(hand);
  buildWeaponGroups(hand,dyn);
  // шлем с визором
  addCyl(g,5.5,6.5,6,2,57.5,0,0,{mat:suitD},12);
  const helm=new THREE.Group(); helm.position.set(4,63,0); g.add(helm);
  addSph(helm,12,0,0,0,0,{mat:suit});
  addBox(helm,6,14,16,-9,-1,0,0,{mat:suitD});
  const visorM=pMat(0x0e2c4a,{r:0.1,m:0.9,env:1.4,emissive:0x0a2c4a,ei:0.7});
  const visor=addSph(helm,10.5,5.5,-0.5,0,0,{mat:visorM}); visor.scale.set(0.78,0.85,0.94);
  const rim=addMesh(helm,new THREE.TorusGeometry(9.3,1.7,10,24),metal,7.5,-0.5,0); rim.rotation.y=Math.PI/2;
  const stripe=addBox(helm,12,3,5,0,11.5,0,0,{mat:orange}); stripe.rotation.z=-0.18;
  addBox(helm,5,3.5,3.5,5,5,10.5,0,{mat:suitD});
  addSph(helm,1.6,7.5,5,10.5,0,{mat:pMat(0xffe9b0,{emissive:0xdd9922,ei:2,r:0.3})});
  addBox(helm,6,5,10,7,-8,0,0,{mat:suitD});
  const hl=makeGlow(32,0xffe9b0,0.85); hl.position.set(22,63,0); g.add(hl); dyn.headGlow=hl;
  const spot=new THREE.SpotLight(0xffe9b0,0,640,0.47,0.55,0);
  spot.position.set(20,62,0); g.add(spot);
  const tgt=new THREE.Object3D(); tgt.position.set(270,-55,0); g.add(tgt); spot.target=tgt; dyn.spot=spot;
  // плащ
  dyn.cloak=addBox(g,3,36,25,-15,32,0,0,{mat:pMat(0x6b5a44,{tex:texPanelDark,r:0.9})});
  dyn.cloak.rotation.z=0.16;
  addBox(dyn.cloak,3.4,3,25.4,0,-17.5,0,0,{mat:pMat(0x4e4130,{r:0.9})});
  // экзоскелет
  dyn.exo=new THREE.Group(); g.add(dyn.exo);
  addBox(dyn.exo,7,17,25,11,49,0,0,{mat:gold});
  addBox(dyn.exo,8,22,20,-15,47,0,0,{mat:gold});
  for(const s of [-1,1]){
    const pad=addSph(dyn.exo,8.5,1,54.5,s*15,0,{mat:gold}); pad.scale.set(1.1,0.75,1.15);
    addBox(dyn.exo,12,9,4,0,33,s*13.5,0,{mat:gold});
  }
  const crestE=addBox(dyn.exo,14,3,4,2,75.5,0,0,{mat:gold}); crestE.rotation.z=-0.15;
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
  const speedMag=Math.hypot(p.vx,p.vy);
  dyn.phase=(dyn.phase||0)+dt*speedMag*0.06;
  const bob=p.moving?Math.abs(Math.sin(dyn.phase))*2.4:Math.sin(t*1.8)*0.6;
  g.position.set(p.x,p.z+bob,p.y);
  g.rotation.set(0,-p.angle,0);
  if(p.moving)g.rotateZ(-0.12*clamp(speedMag/300,0,1.3));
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
      droneGroup.userData.dyn.rotors.forEach((r,i)=>{r.rotation.y+=dt*(i%2?-21:21);});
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
  const stoneM=mat(0x5a6474,{tex:texRock,bump:texRock,bumpScale:0.5,flat:true,r:0.9});
  const trimM=mat(0x39415a,{tex:texPanelDark,m:0.5,r:0.5});
  addBox(g,62,14,62,0,7,0,0,{mat:stoneM});
  addBox(g,48,12,48,0,19,0,0,{mat:stoneM});
  addBox(g,64,3,64,0,15,0,0,{mat:trimM});
  const cm=dynMat(0x5a6474,0x000000,0.1,{r:0.4,m:0.3});
  const cr=addCone(g,20,104,0,76,0,0,{mat:cm},4); cr.rotation.y=Math.PI/4;
  addSph(g,6,0,132,0,0,{mat:cm});
  for(const pp of [[-26,-26],[26,-26],[-26,26],[26,26]]){
    addBox(g,9,34,9,pp[0],17,pp[1],0,{mat:trimM});
    addBox(g,3.5,26,3.5,pp[0],17,pp[1],0,{mat:cm});
    addCone(g,4,10,pp[0],39,pp[1],0,{mat:trimM},4);
  }
  const rune=addMesh(g,new THREE.TorusGeometry(38,1.6,8,36),cm,0,3,0); rune.rotation.x=Math.PI/2;
  const beam=addCyl(g,4,10,430,0,245,0,hex,{transparent:true,opacity:0.3,side:THREE.DoubleSide,depthWrite:false},12);
  beam.castShadow=false; beam.visible=false;
  const glow=makeGlow(155,hex,0.5); glow.position.y=76; glow.visible=false; g.add(glow);
  const lab=makeLabel(label,16,'#eaf2ff'); lab.position.y=162; g.add(lab);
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
  const baseM=mat(0x3d4452,{tex:texPanelDark,m:0.45,r:0.55});
  const hullM=mat(0x68788f,{tex:texPanel,m:0.5,r:0.42});
  const darkM=mat(0x39415a,{tex:texPanelDark,m:0.5,r:0.5});
  const tankM=mat(0xd7dee9,{m:0.8,r:0.25});
  addCyl(g,62,68,10,0,5,0,0,{mat:baseM},24);
  const hz=addMesh(g,new THREE.TorusGeometry(60,2.2,8,40),mat(0xe8b91d,{tex:texHazard,r:0.6}),0,10.5,0); hz.rotation.x=Math.PI/2;
  addBox(g,88,22,52,0,20,0,0,{mat:hullM});
  addBox(g,90,4,54,0,32,0,0,{mat:darkM});
  addBox(g,60,14,36,0,39,0,0,{mat:mat(0x39415a,{tex:texPanel,m:0.5,r:0.45})});
  for(let i2=0;i2<3;i2++)addBox(g,26,3,2,-20,18+i2*6,27,0,{mat:darkM});
  addBox(g,24,12,2,18,22,27,0,{mat:dynMat(0x061208,0xffffff,0.9,{tex:texScreen,emap:true,r:0.4})});
  for(const tz of [-30,30]){
    addCyl(g,7,7,26,-52,22,tz,0,{mat:tankM},12);
    addSph(g,7,-52,35,tz,0,{mat:tankM});
  }
  const cr1=addBox(g,18,12,14,44,16,-30,0,{mat:hullM}); cr1.rotation.y=0.3;
  const cr2=addBox(g,14,10,12,46,14,28,0,{mat:darkM}); cr2.rotation.y=-0.2;
  addCyl(g,4,5,84,0,78,0,0x9aa5b8,{m:0.7,r:0.35},10);
  const dishG=new THREE.Group(); dishG.position.set(0,118,0); g.add(dishG);
  const dish=new THREE.Mesh(new THREE.SphereGeometry(36,24,12,0,Math.PI*2,0,0.95),
    new THREE.MeshStandardMaterial({color:0xc7d2e4,side:THREE.DoubleSide,roughness:0.32,metalness:0.55,envMapIntensity:0.9}));
  dish.rotation.x=Math.PI*0.78; dish.castShadow=true; dishG.add(dish);
  const arm=addCyl(dishG,2,2,34,0,8,17,0x9aa5b8,{m:0.7,r:0.35},8); arm.rotation.x=0.9;
  addSph(dishG,4,0,14,26,0,{mat:mat(0xffd24d,{emissive:0xaa7714,ei:1.2,r:0.3})});
  const blinkMat=dynMat(0xff5c5c,0xff2222,1.6,{r:0.3}); addSph(dishG,5,0,2,0,0,{mat:blinkMat});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(76,2.6,8,48),new THREE.MeshBasicMaterial({color:0xff5c5c,transparent:true,opacity:0.7,depthWrite:false}));
  ring.rotation.x=Math.PI/2; ring.position.y=4; ring.visible=false; g.add(ring);
  const bar=makeBar(135,10,0x4dff7a); bar.position.set(0,164,0); bar.visible=false; g.add(bar);
  const lab=makeLabel('📡 ПЕРЕДАТЧИК «ОРИОН»',17,'#b8ffd0'); lab.position.set(0,188,0); g.add(lab);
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
  addCyl(g,17,19,72,0,48,0,0,{tex:texPanel,m:0.55,r:0.35},18);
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
  const hull=addCyl(g,15,15,92,0,0,0,0,{tex:texPanel,m:0.55,r:0.35},16); hull.rotation.z=Math.PI/2;
  for(let i2=0;i2<3;i2++)addBox(g,7,4,2.4,-14+i2*13,5,14.6,0xffd9a0,{emissive:0xcc8a2a,ei:1.4,r:0.3});
  const nose=addCone(g,15,36,62,0,0,0,{tex:texPanel,m:0.5,r:0.4,emissive:0x3a1c02,ei:0.6},16); nose.rotation.z=-Math.PI/2;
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
