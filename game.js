'use strict';
/* ================= Dark Side Moon — движок ================= */
const cv=document.getElementById('game'), ctx=cv.getContext('2d');
const mm=document.getElementById('minimap'), mmx=mm.getContext('2d');
let VW=0,VH=0,DPR=1;
function resize(){DPR=Math.min(window.devicePixelRatio||1,1.5);VW=window.innerWidth;VH=window.innerHeight;cv.width=VW*DPR;cv.height=VH*DPR;cv.style.width=VW+'px';cv.style.height=VH+'px';}
window.addEventListener('resize',resize);resize();
const $=id=>document.getElementById(id);
function storeGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
function storeSet(k,v){try{localStorage.setItem(k,v);}catch(e){}}
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const dist=(x1,y1,x2,y2)=>Math.hypot(x2-x1,y2-y1);
const rnd=(a,b)=>a+Math.random()*(b-a);
function mulberry(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
const WORLD={w:4200,h:3200};
const DAY_SECONDS=240; // 1 игровой день = 4 мин реального (день 150с + ночь 90с)
const BUILD_TIME_SCALE=0.35, CRAFT_TIME_SCALE=0.6; // ускорение по ТЗ для веба
const ZONES=[
 {id:'crater',name:'Кратерная зона',cx:760,cy:640,rx:680,ry:580,color:'#4a2c26'},
 {id:'ice',name:'Ледяные пещеры',cx:1500,cy:2450,rx:620,ry:520,color:'#b9d6e8'},
 {id:'sea',name:'Море осколков',cx:3320,cy:2020,rx:920,ry:660,color:'#12456e'},
 {id:'forest',name:'Лес теней',cx:2950,cy:760,rx:900,ry:640,color:'#17352c'},
 {id:'meadow',name:'Поляна разбитых кораблей',cx:760,cy:1650,rx:760,ry:640,color:'#8a8d94'},
];
function zoneOf(x,y){
  // порядок важен: кратер и море перекрывают соседей
  const sea=ZONES.find(z=>z.id==='sea');
  const inSea=Math.pow((x-sea.cx)/sea.rx,2)+Math.pow((y-sea.cy)/sea.ry,2)<1;
  for(const z of ZONES){if(Math.pow((x-z.cx)/z.rx,2)+Math.pow((y-z.cy)/z.ry,2)<1) return z;}
  // ближайшая зона для подписей вне эллипсов
  let best=ZONES[0],bd=1e18;for(const z of ZONES){const d=dist(x,y,z.cx,z.cy);if(d<bd){bd=d;best=z;}}return best;
}
function inWater(x,y){const s=ZONES[2];return Math.pow((x-s.cx)/(s.rx*0.86),2)+Math.pow((y-s.cy)/(s.ry*0.84),2)<1;}
function inCrater(x,y){const c=ZONES[0];return Math.pow((x-c.cx)/(c.rx*0.72),2)+Math.pow((y-c.cy)/(c.ry*0.72),2)<1;}

/* ---------- Аудио (процедурное) ---------- */
let AC=null,muted=false;
function audio(){if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)();}catch(e){}}if(AC&&AC.state==='suspended')AC.resume();return AC;}
function beep(f0,f1,dur,type,vol){
  if(muted)return;const a=audio();if(!a)return;
  const o=a.createOscillator(),g=a.createGain();o.type=type||'square';
  o.frequency.setValueAtTime(f0,a.currentTime);o.frequency.exponentialRampToValueAtTime(Math.max(f1,1),a.currentTime+dur);
  g.gain.setValueAtTime(vol||0.06,a.currentTime);g.gain.exponentialRampToValueAtTime(0.0001,a.currentTime+dur);
  o.connect(g).connect(a.destination);o.start();o.stop(a.currentTime+dur);
}
function noiseBurst(dur,vol,freq){
  if(muted)return;const a=audio();if(!a)return;
  const len=a.sampleRate*dur,buf=a.createBuffer(1,len,a.sampleRate),d=buf.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
  const s=a.createBufferSource();s.buffer=buf;const f=a.createBiquadFilter();f.type='lowpass';f.frequency.value=freq||1200;
  const g=a.createGain();g.gain.value=vol||0.12;s.connect(f).connect(g).connect(a.destination);s.start();
}
const SFX={
  shoot(){beep(900,180,0.14,'sawtooth',0.05);},
  grav(){beep(300,60,0.3,'sawtooth',0.1);noiseBurst(0.25,0.12,500);},
  melee(){noiseBurst(0.12,0.1,3000);beep(1400,300,0.1,'triangle',0.05);},
  stun(){beep(500,1500,0.35,'sine',0.09);setTimeout(()=>beep(500,1500,0.35,'sine',0.07),120);},
  hit(){noiseBurst(0.09,0.12,800);},
  hurt(){beep(220,70,0.22,'square',0.1);},
  pickup(){beep(700,1150,0.09,'sine',0.06);},
  craft(){beep(600,600,0.08,'triangle',0.07);setTimeout(()=>beep(900,900,0.12,'triangle',0.07),90);},
  build(){noiseBurst(0.15,0.1,600);beep(200,120,0.12,'square',0.06);},
  alarm(){beep(880,880,0.14,'square',0.07);setTimeout(()=>beep(880,880,0.14,'square',0.07),180);},
  obelisk(){[440,554,659,880].forEach((f,i)=>setTimeout(()=>beep(f,f,0.5,'sine',0.08),i*130));},
  boom(){noiseBurst(0.5,0.22,350);beep(120,30,0.5,'sine',0.14);},
  jump(){beep(300,520,0.12,'sine',0.03);},
  ui(){beep(800,800,0.05,'sine',0.04);},
};

/* ---------- Состояние игры ---------- */
let G=null;
let nextUid=1;
function newPlayer(){
  return {x:760,y:1560,vx:0,vy:0,z:0,vz:0,r:16,angle:-Math.PI/2,
    hp:1000,maxHp:1000,suit:750,maxSuit:750,o2:600,maxO2:600,food:600,maxFood:600,water:600,maxWater:600,energy:1500,maxEnergy:1500,
    rad:0,co2:0,sneak:false,sprinting:false,moving:false,flashlight:true,dead:false,
    inv:{metal:5,plastic:2,cell:3,survival:1,nano_paste:2,blaster:1},
    equipped:{},weapon:'blaster',weaponAmmo:{blaster:{mag:999},revolver:{mag:6,reload:0},gravgun:{mag:1,reload:0}},
    lastDamageT:-99,lastCombatT:-99,stunT:0,healOverTime:null,sealT:0,invisT:0,cloakOn:false,exo:false,
    airHurtT:0};
}
function freshGame(){
  nextUid=1;
  const g={
    started:false,paused:false,over:false,endless:false,time:0,simTime:0,
    day:1,cycleT:0.12, // ~08:50 утра первого дня
    player:newPlayer(),buildings:[],mobs:[],nodes:[],drops:[],projs:[],parts:[],floats:[],
    chests:[],diaries:[],obelisk:{red:false,blue:false,green:false},
    boss:null,bossDefeated:false,transmitter:{built:false,charged:false,defending:false,hp:1000,wave:0,waveT:0,x:820,y:620},
    questStage:0,questFlags:{built:0,crafted:0,kills:0},
    stats:{kills:0,crafted:0,built:0,harvested:0,days:0},
    journal:[{title:'Пролог. «Горизонт-7»',text:'Вы пилот «Горизонт-7», прибывший к базе «Артемида». База разрушена, экипаж пропал, связи с Землёй нет. Красная кнопка маяка — единственная надежда на спасение. Но сначала нужно выжить.'}],
    baseE:{stored:400,cap:500,gen:40,demand:0,outMax:0,empT:0},
    herm:{inside:false,hasO2:false,hasFilter:false,cells:0,openT:0},
    hermCells:new Set(),corpseQueue:0,
    event:{name:'',t:0,kind:null},trader:null,portal:null,artifactsFound:[],artifactSpots:[],
    channel:null,noisePoint:null,drone:null,landedShipT:0,winT:0,waveSpawnT:0,
    meteorT:0,saveTimer:0,scanT:0,hudT:0,logT:0,
  };
  genWorld(g);
  // стартовый спасательный модуль — хаб и аварийный генератор
  g.buildings.push({uid:nextUid++,type:'lander',x:620,y:1440,w:170,h:110,rot:0,hp:1200,maxHp:1200,built:1,buildTime:1,mode:null,buffer:{},timer:0,active:true,powered:true,solid:true,kind:'lander'});
  return g;
}
const WEAPONS={
  blaster:{name:'🔫 Бластер',dmg:45,cd:0.18,ecost:3,mag:999,reload:0},
  acoustic:{name:'🔊 Акустический излучатель',dmg:0,cd:10,ecost:25,mag:1,reload:2,stun:10},
  holo:{name:'👻 Голопроектор',dmg:0,cd:5,ecost:30,mag:1,reload:0,invis:5},
  revolver:{name:'🔫 Лазерный револьвер',dmg:250,cd:0.75,ecost:25,mag:6,reload:5},
  gravgun:{name:'🚀 Гравитационная винтовка',dmg:750,cd:1.6,ecost:200,mag:1,reload:3,aoe:95},
  katana:{name:'🗡️ Нано-катана',dmg:250,cd:0.45,ecost:30,mag:999,reload:0,melee:true},
};
function hasItem(id,n){return ((G&&G.player.inv[id])||0)>=(n||1);}
function invCount(id){return (G&&G.player.inv[id])||0;}
function maxSlots(){const p=G.player;let s=15;if(p.equipped.cart)s+=10;if(p.equipped.drone)s+=8;for(const b of G.buildings){const d=BUILD_MAP[b.type];if(d&&d.storage&&b.built>=1)s+=d.storage;}return s;}
function invSlotsUsed(){return Object.keys(G.player.inv).filter(k=>G.player.inv[k]>0).length;}
function totalWeight(){let w=0;for(const k in G.player.inv){const r=RES[k];if(r)w+=r.w*G.player.inv[k];}return w;}
function addItem(id,n,silent){
  const p=G.player;if(!p.inv[id])p.inv[id]=0;
  // проверка слотов и веса для НОВЫХ типов и больших стопок
  const isNew=p.inv[id]===0;
  if(isNew&&invSlotsUsed()>=maxSlots()){toast('🎒 Рюкзак полон! ('+maxSlots()+' слотов). Постройте хранилище или сбросьте лишнее.','bad');return false;}
  p.inv[id]+=n;invDirty=true;
  if(G&&G.questFlags){if(id==='metal')G.questFlags.metalGot=(G.questFlags.metalGot||0)+n;if(id==='stone')G.questFlags.stoneGot=(G.questFlags.stoneGot||0)+n;}
  if(!silent&&(RES[id]||ITEM_NAMES[id])){/* звук в местах вызова */}
  return true;
}
function removeItem(id,n){const p=G.player;if((p.inv[id]||0)<n)return false;p.inv[id]-=n;if(p.inv[id]<=0)delete p.inv[id];invDirty=true;return true;}
function canAfford(cost){for(const k in cost)if(invCount(k)<cost[k])return false;return true;}
function payCost(cost){for(const k in cost)removeItem(k,cost[k]);}

/* ---------- Генерация мира ---------- */
function genWorld(g){
  const R=mulberry(777001);
  const rr=(a,b)=>a+R()*(b-a);
  // Декорации и залежи
  const pools=[
    {zone:'meadow',types:{stone:34,metal:34,crystal:5,sand:6,ice:4},n:64},
    {zone:'forest',types:{crystal:42,thermal:14,stone:14,slime:16,metal:8},n:64},
    {zone:'sea',types:{sand:48,stone:14,metal:14,crystal:10,slime:8},n:52},
    {zone:'ice',types:{ice:46,stone:28,crystal:14,thermal:5,slime:5},n:52},
    {zone:'crater',types:{radsand:36,stone:26,thermal:14,metal:20},n:54},
  ];
  let nid=1;
  for(const pool of pools){
    const z=ZONES.find(z=>z.id===pool.zone);
    const entries=Object.entries(pool.types);const total=entries.reduce((s,e)=>s+e[1],0);
    for(let i=0;i<pool.n;i++){
      let x,y,tries=0;
      do{const a=R()*Math.PI*2,d=Math.sqrt(R())*0.92;x=z.cx+Math.cos(a)*z.rx*d;y=z.cy+Math.sin(a)*z.ry*d;tries++;}
      while(inWater(x,y)&&pool.zone!=='sea'&&tries<8);
      let pick=R()*total,type=entries[0][0];
      for(const e of entries){pick-=e[1];if(pick<=0){type=e[0];break;}}
      const maxAmt=(type==='thermal'||type==='radsand')?3:(type==='crystal'?4:6);
      g.nodes.push({id:nid++,type,x,y,amt:maxAmt,max:maxAmt,nextAt:0,seed:R()*10});
    }
  }
  // декорации
  g.decor=[];
  for(let i=0;i<900;i++){
    const x=rr(40,WORLD.w-40),y=rr(40,WORLD.h-40),z=zoneOf(x,y).id;
    let kind='rock';
    if(z==='forest')kind=R()<0.72?'tree':'rock';
    else if(z==='ice')kind=R()<0.55?'shard':'rock';
    else if(z==='sea')kind=R()<0.5?'island':'rock';
    else if(z==='meadow')kind=R()<0.3?'wreck':'rock';
    else if(z==='crater')kind=R()<0.6?'rock':'radpool';
    g.decor.push({x,y,kind,s:rr(0.6,1.5),rot:R()*6.28,z});
  }
  // Сундуки с припасами
  const chestDefs=[
    {x:520,y:1620,loot:{metal:6,plastic:3,cell:2,stone:4}},
    {x:980,y:1420,loot:{metal:4,cell:3,slime:3}},
    {x:3290,y:980,loot:{crystal:4,cell:3,metal:3}},
    {x:1660,y:2320,loot:{ice:5,stone:4,survival:1}},
    {x:1020,y:430,loot:{alloy:1,cell:3,radsand:2}},
    {x:2900,y:1620,loot:{sand:5,cell:2,ice:3}},
  ];
  chestDefs.forEach((c,i)=>g.chests.push({id:i+1,x:c.x,y:c.y,loot:c.loot,openedDay:0}));
  // Дневники экипажа
  g.diaries=[
    {id:'d1',x:650,y:1530,done:false,title:'📓 Дневник механика',text:'День 3. «Сапфировый дрейф» усиливается. Обелиски на Поляне, в Море и в Лесу гудят по ночам — они как-то связаны с сердечником аномалии в Лесу теней. Если активируем все три — щит сердечника спадёт. Капитан верил, что «Орион» в кратере ещё можно починить…'},
    {id:'d2',x:3120,y:720,done:false,title:'📓 Последние записи капитана',text:'Пожиратель кристаллов неутолим. Он питается энергией обелисков. Убейте сердечник в Лесу теней, потом — передатчик «Орион» в кратере: 3 сплава, 5 ячеек, 2 кристалла и 2000 эл в сети. Держитесь 10 минут — волны будут страшные. Спасатели прилетят. Обещаю.'},
    {id:'d3',x:3060,y:1780,done:false,title:'📓 Запись биолога',text:'Ночью здешние твари агрессивнее на треть, а големы — быстрее и больнее. Песчаные акулы выпрыгивают на берег за добычей. Под водой у Синего обелиска темно и страшно… но кристаллы светятся — их легче собирать в темноте.'},
  ];
  g.spawners=[];
  const addSp=(type,x,y)=>g.spawners.push({type,x,y,mob:null,timer:rnd(0,20)});
  for(let i=0;i<13;i++)addSp('crab',rr(200,1400),rr(1000,2200));
  for(let i=0;i<3;i++)addSp('crab',rr(300,1200),rr(300,900));
  for(let i=0;i<8;i++)addSp('golem',rr(2300,3600),rr(250,1300));
  for(let i=0;i<6;i++)addSp('eagle',rr(2600,3900),rr(1500,2400));
  for(let i=0;i<7;i++){let x,y,t=0;do{x=rr(2700,3900);y=rr(1600,2500);}while(!inWater(x,y)&&++t<20);addSp('shark',x,y);}
  // Босс
  g.boss=spawnMob(g,'boss',2650,1080,true);
  g.boss.dormant=true;g.boss.name='Пожиратель кристаллов';
  g.mobs.push(g.boss);
}
/* ---------- Мобы ---------- */
function mobScaleHp(){return 1+Math.min((G.day-1)*0.05,2);} // +5%/день, кап 300%
function spawnMob(g,type,x,y,isBoss){
  const t=MOBTYPES[type];const scale=(g===G)?mobScaleHp():1;
  const gold=type==='goldgolem';
  return {uid:nextUid++,type,x,y,vx:0,vy:0,r:t.r,hp:Math.round(t.hp*scale),maxHp:Math.round(t.hp*scale),
    suit:t.suit,dmg:t.dmg,speed:t.speed*(gold?1:1),color:t.color,
    state:type==='crab'?'hidden':'chase',atkT:rnd(0.5,1.5),flashT:0,stunT:0,knockX:0,knockY:0,
    targetMode:'player',anchorX:x,anchorY:y,homeX:x,homeY:y,wanderT:rnd(1,4),anim:rnd(0,6),
    isBoss:!!isBoss,slamT:6,slamPhase:0,slamX:0,slamY:0,aggro:false,noiseInvestT:0};
}

/* ---------- UI: тосты, лог, квесты ---------- */
let invDirty=true, craftCat='Защита и медицина', buildCat='Стены и пол';
let buildSel=null, buildRot=0, demolishMode=false, selectedBuilding=null;
ITEM_NAMES.blaster={name:'Бластер',icon:'🔫',desc:'Стартовый. Клавиша [1/0]',use:'weapon'};
function ensureDyn(){if(!G.craftQueue)G.craftQueue=[];if(!G.questFlags.artifacts)G.questFlags.artifacts=0;}
function toast(msg,cls){
  const box=$('toasts'),d=document.createElement('div');d.className='toast '+(cls||'');d.textContent=msg;box.appendChild(d);
  setTimeout(()=>{d.style.opacity='0';d.style.transition='opacity .5s';},3600);setTimeout(()=>d.remove(),4200);
  while(box.children.length>4)box.firstChild.remove();
}
function log(msg,cls){
  const box=$('logBox'),d=document.createElement('div');d.className='logLine '+(cls||'');d.textContent=msg;box.appendChild(d);
  setTimeout(()=>{d.style.opacity='0.55';},6000);setTimeout(()=>d.remove(),9000);
  while(box.children.length>6)box.firstChild.remove();
}
function banner(msg,ms){
  const b=$('objectiveBanner');b.textContent=msg;b.classList.remove('hidden');b.style.opacity='1';
  clearTimeout(b._t);b._t=setTimeout(()=>{b.style.opacity='0';setTimeout(()=>b.classList.add('hidden'),500);},ms||4200);
}
function forceAdd(id,n){const p=G.player;p.inv[id]=(p.inv[id]||0)+n;invDirty=true;return true;}
function getDef(id){return RES[id]||ITEM_NAMES[id]||{name:id,icon:'❓',desc:''};}
function costText(cost){
  return Object.entries(cost).map(([k,v])=>{const ok=invCount(k)>=v;return '<span class="'+(ok?'':'no')+'">'+getDef(k).icon+' '+getDef(k).name+' ×'+v+' ('+invCount(k)+')</span>';}).join(' · ');
}
function refreshEquip(){
  const p=G.player;
  p.cloakOn=!!(p.equipped.cloak&&hasItem('lead_cloak'));
  p.exo=!!(p.equipped.exo&&hasItem('exo'));
  if(p.weapon!=='blaster'&&!hasItem(p.weapon))p.weapon='blaster';
  invDirty=true;
}
function setWeapon(w){
  const p=G.player;
  if(w==='blaster'||hasItem(w)){p.weapon=w;invDirty=true;SFX.ui();log('Оружие: '+WEAPONS[w].name);}
  else toast('У вас нет: '+WEAPONS[w].name+'. Скрафтите его [Tab].','bad');
}
function hurtFx(kind){const v=$('vignette');v.classList.remove('danger','rad');void v.offsetWidth;if(kind)v.classList.add(kind);setTimeout(()=>v.classList.remove('danger','rad'),350);}
function healPlayer(n){const p=G.player;p.hp=clamp(p.hp+n,0,p.maxHp*(p.exo?1:1));}
function damagePlayer(suitDmg,playerDmg,src){
  const p=G.player;if(p.dead||!G.started)return;
  if(p.invisT>0&&src!=='rad')return;
  let sd=suitDmg,pd=playerDmg;
  if(p.exo){sd*=0.5;pd*=0.5;}
  const tier=suitTier(p.suit);
  const mult=p.suit<=0?1:(tier===2?0.75:tier===1?0.5:0.35);
  p.suit=clamp(p.suit-sd,0,p.maxSuit);
  p.hp=clamp(p.hp-pd*mult,0,p.maxHp);
  p.lastDamageT=G.time;p.lastCombatT=G.time;
  if(p.suit<=0&&p.airHurtT<=0){p.airHurtT=5;log('⚠️ РАЗГЕРМЕТИЗАЦИЯ! Используйте нано-пасту [H] за 5 секунд!','bad');SFX.alarm();}
  hurtFx(p.suit<=0?'danger':'');SFX.hurt();
  if(p.hp<=0)die(src||'урон');
}
function suitTier(s){const pc=s/G.player.maxSuit*100;return pc<=0?3:pc<=25?2:pc<=50?1:0;}
function radDamage(rate,dt){
  // rate уже с учётом накидки
  const p=G.player;p.hp=clamp(p.hp-rate*dt,0,p.maxHp);p.rad=clamp(p.rad+rate*dt*2,0,100);
  if(p.rad>70)hurtFx('rad');
  if(p.hp<=0)die('радиация');
}
function die(cause){
  const p=G.player;if(p.dead)return;p.dead=true;G.over=true;
  $('deathCause').textContent='Причина: '+(cause||'повреждения')+'. Спасательная капсула доставила вас к модулю «Горизонт-7». Рюкзак сохранён.';
  $('deathStats').innerHTML=statsHTML();
  $('deathScreen').classList.remove('hidden');SFX.boom();
}
function statsHTML(){
  const s=G.stats;
  return '📅 Дней прожито: <b>'+G.day+'</b> (рекорд: '+(Math.max(G.day,+(storeGet('dsm_best_day')||0)))+')<br>'+
  '💀 Убийств мобов: <b>'+s.kills+'</b> · 🔨 Скрафчено: <b>'+s.crafted+'</b> · 🏗️ Построено: <b>'+s.built+'</b><br>'+
  '⛏️ Добыто вручную: <b>'+s.harvested+'</b> · 💎 Артефактов: <b>'+G.artifactsFound.length+'/7</b><br>'+
  '📜 Этап сюжета: <b>'+questTitle()+'</b>';
}
function questTitle(){
  const st=G.questStage;
  if(G.endless)return 'Бесконечное выживание';
  return ['Выжить и собрать припасы','Скрафтить снаряжение','Построить базу','Активировать обелиски','Убить Пожирателя кристаллов','Починить передатчик «Орион»','Накопить 2000 эл в сети','Держать оборону «Ориона»','Эвакуация!'][st]||'Бесконечность';
}
function questSub(){
  const f=G.questFlags,ob=G.obelisk;
  switch(G.questStage){
    case 0:return 'Обломки металла: '+Math.min(f.metalGot||0,10)+'/10 · Лунный камень: '+Math.min(f.stoneGot||0,5)+'/5 · [E] у залежей, сундуки у разбитых кораблей.';
    case 1:return 'Скрафтите 2 предмета [Tab]: сейчас '+Math.min(f.crafted||0,2)+'/2. Совет: нано-паста и лазерный револьвер.';
    case 2:return 'Постройте [B]: солнечную панель, батарею и любую станцию добычи/переработки. Сеть — от модуля или распределительного щитка (радиус ~45 м).';
    case 3:return '🔴 Красный (Поляна) '+(ob.red?'✅':'⬜')+' · 🔵 Синий под водой (Море) '+(ob.blue?'✅':'⬜')+' · 🟢 Зелёный (Лес теней) '+(ob.green?'✅':'⬜')+' — [E], 50 эл, удерживайте точку!';
    case 4:return 'Сердечник аномалии в Лесу теней (юго-запад леса). Щит снят — бейте кристалл! 5000 ХП.';
    case 5:return 'Кратер: нужно 3 редких сплава, 5 ячеек, 2 кристалла → [E] у «Ориона». Требуется свинцовая накидка!';
    case 6:return 'В сети должно храниться 2000 эл (нужна средняя батарея 3000). Сейчас: '+Math.floor(G.baseE.stored)+' / 2000.';
    case 7:return 'Волна '+Math.min(G.transmitter.wave,5)+'/5. Передатчик: '+Math.ceil(G.transmitter.hp)+' ХП. Не дайте его разрушить!';
    case 8:return 'Спасательный корабль уже летит…';
    default:return 'Артефактов: '+G.artifactsFound.length+'/7 · Торговец каждые 5 дней · Золотой голем = легендарный сплав · Цель — 101 день!';
  }
}
function questTarget(){
  const ob=G.obelisk;
  switch(G.questStage){
    case 0:{let b=null,bd=1e18;for(const n of G.nodes){if((n.type==='metal'||n.type==='stone')&&n.amt>0){const d=dist(n.x,n.y,G.player.x,G.player.y);if(d<bd){bd=d;b=n;}}}return b?{x:b.x,y:b.y}:null;}
    case 1:return {x:G.player.x,y:G.player.y};
    case 2:{const l=G.buildings.find(b=>b.type==='lander');return l?{x:l.x,y:l.y}:null;}
    case 3:{
      const pts={red:{x:1020,y:1240},blue:{x:3450,y:2150},green:{x:3050,y:640}};
      let best=null,bd=1e18;for(const k in pts)if(!ob[k]){const d=dist(pts[k].x,pts[k].y,G.player.x,G.player.y);if(d<bd){bd=d;best=pts[k];}}return best;}
    case 4:return G.boss&&!G.bossDefeated?{x:G.boss.x,y:G.boss.y}:{x:2650,y:1080};
    case 5:case 6:case 7:case 8:return {x:G.transmitter.x,y:G.transmitter.y};
    default:return null;
  }
}
function updateQuest(){
  ensureDyn();const f=G.questFlags;
  if(G.endless)return;
  if(G.questStage===0&&((f.metalGot||0)>=10&&(f.stoneGot||0)>=5)){G.questStage=1;banner('✅ Припасы собраны! Скрафтите снаряжение [Tab]');log('Шаг 1 выполнен. Теперь крафт.','good');}
  else if(G.questStage===1&&(f.crafted||0)>=2){G.questStage=2;banner('✅ Снаряжение готово! Постройте базу [B]');}
  else if(G.questStage===2){
    const hasSolar=G.buildings.some(b=>b.type==='solar'||b.type==='solar2');
    const hasBatt=G.buildings.some(b=>b.type==='battS'||b.type==='battM'||b.type==='battL');
    const hasSt=G.buildings.some(b=>['drill','separator','extractor','sandfilter','icedrill','smelter','compressor','processor'].includes(b.type));
    if(hasSolar&&hasBatt&&hasSt){G.questStage=3;banner('🏗️ База работает! Активируйте 3 обелиска');log('Сеть: генерация '+Math.round(G.baseE.gen)+' эл/сек. Красный обелиск — на Поляне, рядом с вами.','story');}
  }
  else if(G.questStage===3&&G.obelisk.red&&G.obelisk.blue&&G.obelisk.green){
    G.questStage=4;banner('🟢 Щит сердечника аномалии снят! Убейте Пожирателя кристаллов');
    if(G.boss)log('В Лесу теней пробудился Пожиратель кристаллов (5000 ХП).','story');
  }
  else if(G.questStage===4&&G.bossDefeated){G.questStage=5;banner('☠️ Сердечник уничтожен! Теперь — починить «Орион» в кратере');}
  else if(G.questStage===5&&G.transmitter.built){G.questStage=6;banner('🔧 «Орион» починен! Накопите 2000 эл в аккумуляторах');}
  else if(G.questStage===6&&G.baseE.stored>=2000){log('⚡ В сети 2000 эл! Подойдите к «Ориону» и нажмите [E] дважды — начнётся оборона.','good');}
}
/* ---------- Использование предметов ---------- */
function useItem(id){
  const p=G.player;ensureDyn();
  if(!hasItem(id))return;
  const def=getDef(id);
  if(RES_USE[id]&&!ITEM_NAMES[id]){
    if(!removeItem(id,1))return;const u=RES_USE[id];
    if(u.food)p.food=clamp(p.food+u.food,0,p.maxFood);if(u.water)p.water=clamp(p.water+u.water,0,p.maxWater);
    if(u.energy)p.energy=clamp(p.energy+u.energy,0,p.maxEnergy);
    toast(u.msg);SFX.pickup();return;
  }
  if(id==='tapeRes'){if(!removeItem(id,1))return;p.suit=clamp(p.suit+30,0,p.maxSuit);toast('Изолирующая лента: +30 ХП скафандру');SFX.ui();return;}
  if(id==='foam'){if(!removeItem(id,1))return;p.suit=clamp(p.suit+20,0,p.maxSuit);toast('Герметизирующая пена: +20 ХП скафандру');SFX.ui();return;}
  const use=(ITEM_NAMES[id]||{}).use||'';
  if(use==='healSuit'){if(!removeItem(id,1))return;p.suit=clamp(p.suit+150,0,p.maxSuit);p.airHurtT=0;toast('💉 Нано-паста: +150 ХП скафандру');SFX.craft();}
  else if(use==='sealSuit'){if(!removeItem(id,1))return;p.suit=clamp(p.suit+50,0,p.maxSuit);p.sealT=300;toast('🩹 Герметизирующая лента: +50 ХП (5 мин)');}
  else if(use==='regenHp'){if(!removeItem(id,1))return;p.healOverTime={rate:10,t:5};toast('❤️‍🩹 Регенератор: +50 ХП за 5 сек');}
  else if(use==='bigHeal'){if(!removeItem(id,1))return;p.healOverTime={rate:20,t:10};toast('🧰 Аптечка: +200 ХП за 10 сек');}
  else if(use==='survival'){if(!removeItem(id,1))return;p.food=clamp(p.food+100,0,p.maxFood);p.water=clamp(p.water+100,0,p.maxWater);toast('🎒 Набор для выживания: +100 сытости, +100 воды');SFX.pickup();}
  else if(use==='equip:cloak'){p.equipped.cloak=!p.equipped.cloak;refreshEquip();toast(p.equipped.cloak?'🦺 Свинцовая накидка надета: −90% радиации':'Накидка снята');}
  else if(use==='equip:cart'){p.equipped.cart=!p.equipped.cart;invDirty=true;toast(p.equipped.cart?'🛒 Тележка: +10 слотов, −20% скорости':'Тележка убрана');}
  else if(use==='equip:drone'){
    p.equipped.drone=!p.equipped.drone;invDirty=true;
    if(p.equipped.drone&&!G.drone)G.drone={x:p.x,y:p.y-60,t:0};
    if(!p.equipped.drone)G.drone=null;
    toast(p.equipped.drone?'🛸 Антигравитационная платформа запущена: +8 слотов, собирает лут':'Платформа припаркована');
  }
  else if(use==='equip:detector'){p.equipped.detector=!p.equipped.detector;invDirty=true;toast(p.equipped.detector?'🧭 Детектор ресурсов ВКЛ (10 эл/сек)':'Детектор выключен');}
  else if(use==='equip:exo'){p.equipped.exo=!p.equipped.exo;refreshEquip();toast(p.equipped.exo?'🤖 Экзоскелет «Колосс» активирован: −50% урона!':'Экзоскелет отключён');SFX.obelisk();}
  else if(use==='weapon'){setWeapon(id);}
  else if(use==='tool'){toast(def.icon+' '+def.name+' готов к работе. '+def.desc);}
  else if(use==='decoy'){deployDecoy();}
  else if(use==='flare'){deployFlare();}
  else toast(def.name+': '+def.desc);
  refreshEquip();
}
function deployDecoy(){
  if(!removeItem('decoy',1))return;
  G.noisePoint={x:G.player.x,y:G.player.y,t:30,kind:'decoy'};
  toast('🎵 Акустическая приманка шумит 30 сек — мобы идут на звук!');SFX.stun();
}
function deployFlare(){
  if(!removeItem('flare',1))return;
  G.noisePoint={x:G.player.x,y:G.player.y,t:10,kind:'flare'};
  spawnParts(G.player.x,G.player.y,'#ffd24d',36,260);
  toast('🎆 Сигнальная ракета! Мобы в радиусе 100 м бегут на вспышку!');SFX.boom();
}
function doScanner(){
  if(!hasItem('scanner')){toast('Нужен диагностический сканер (крафт [Tab])','bad');return;}
  const p=G.player;if(p.energy<5){toast('Нет энергии скафандра','bad');return;}
  p.energy-=5;G.scanT=20;
  let nearestMob=null,bd=1e18;for(const m of G.mobs){if(m.hp<=0)continue;const d=dist(m.x,m.y,p.x,p.y);if(d<bd){bd=d;nearestMob=m;}}
  let nearestNode=null;bd=1e18;for(const n of G.nodes){if(n.amt<=0)continue;const d=dist(n.x,n.y,p.x,p.y);if(d<bd){bd=d;nearestNode=n;}}
  if(nearestMob)log('📡 Сканер: '+MOBTYPES[nearestMob.type].name+' · '+Math.round(dist(nearestMob.x,nearestMob.y,p.x,p.y))+' м · ХП '+Math.ceil(nearestMob.hp)+'/'+nearestMob.maxHp+' · '+MOBTYPES[nearestMob.type].desc,'story');
  if(nearestNode)log('📡 Сканер: залежи «'+RES[nearestNode.type].name+'» · '+Math.round(dist(nearestNode.x,nearestNode.y,p.x,p.y))+' м','story');
  beep(1200,600,0.2,'sine',0.06);
}
/* ---------- Рюкзак / крафт ---------- */
function renderInv(){
  const p=G.player;
  $('invInfo').innerHTML='🎒 Слоты: <b>'+invSlotsUsed()+'/'+maxSlots()+'</b> · ⚖️ Вес: <b>'+totalWeight().toFixed(0)+' кг</b> (перегруз >120 кг — замедление)<br>💡 Клик — использовать. Детектор/накидка/тележка/дрон/экзоскелет — вкл/выкл кликом.';
  const grid=$('invGrid');grid.innerHTML='';
  const ids=Object.keys(p.inv).filter(k=>p.inv[k]>0).sort((a,b)=>((RES[b]?2:0)+(ITEM_NAMES[b]?1:0))-((RES[a]?2:0)+(ITEM_NAMES[a]?1:0)));
  if(!ids.length)grid.innerHTML='<div style="grid-column:1/-1;color:#789;font-size:13px">Пусто. Добывайте ресурсы с залежей [E] и разбитых кораблей.</div>';
  for(const id of ids){
    const d=getDef(id),el=document.createElement('div');el.className='invItem';
    if(p.equipped.cloak&&id==='lead_cloak')el.classList.add('eq');
    if(p.equipped.cart&&id==='cart')el.classList.add('eq');
    if(p.equipped.drone&&id==='antigrav')el.classList.add('eq');
    if(p.equipped.detector&&id==='detector')el.classList.add('eq');
    if(p.equipped.exo&&id==='exo')el.classList.add('eq');
    if(p.weapon===id)el.classList.add('weaponEq');
    el.innerHTML='<span class="cnt">×'+p.inv[id]+'</span>'+d.icon+'<small>'+d.name+'</small>';
    el.title=d.desc||'';
    el.onclick=()=>{useItem(id);renderInv();renderHotbar();};
    grid.appendChild(el);
  }
  // вкладки крафта
  const tabs=$('craftTabs');tabs.innerHTML='';
  for(const c of CRAFT_CATS){
    const b=document.createElement('button');b.textContent=c;b.className=c===craftCat?'on':'';
    b.onclick=()=>{craftCat=c;SFX.ui();renderInv();};tabs.appendChild(b);
  }
  const list=$('craftList');list.innerHTML='';
  for(const r of CRAFTS.filter(x=>x.cat===craftCat)){
    const locked=r.secret&&G.day<101;
    const el=document.createElement('div');el.className='recipe';
    el.innerHTML='<div class="ic">'+r.icon+'</div><div class="inf"><div class="nm">'+r.name+(locked?' 🔒':'')+'</div><div class="ds">'+(locked?'Секретный крафт. Откроется на 101-й день бесконечного режима.':r.desc)+'</div><div class="cost">'+costText(r.cost)+' · ⏱ '+(r.time*CRAFT_TIME_SCALE).toFixed(0)+' сек'+(r.energy?' · 🔋 '+r.energy+' эл':'')+'</div></div>';
    const btn=document.createElement('button');btn.textContent=locked?'🔒 101 день':'Крафт';
    btn.disabled=locked||!canAfford(r.cost)||((G.player.energy||0)<r.energy);
    btn.onclick=()=>startCraft(r);
    el.appendChild(btn);list.appendChild(el);
  }
}
function startCraft(r){
  ensureDyn();
  if(!canAfford(r.cost)){toast('Не хватает ресурсов','bad');return;}
  if(G.player.energy<r.energy){toast('Не хватает энергии скафандра','bad');return;}
  payCost(r.cost);G.player.energy-=r.energy;
  G.craftQueue.push({id:r.id,name:r.name,icon:r.icon,t:r.time*CRAFT_TIME_SCALE,total:r.time*CRAFT_TIME_SCALE});
  toast('🔨 Крафт: '+r.name+' ('+(r.time*CRAFT_TIME_SCALE).toFixed(0)+' сек)');SFX.build();renderInv();
}
function updateCrafts(dt){
  ensureDyn();if(!G.craftQueue.length)return;
  for(const q of G.craftQueue)q.t-=dt;
  const done=G.craftQueue.filter(q=>q.t<=0);
  if(done.length){
    G.craftQueue=G.craftQueue.filter(q=>q.t>0);
    for(const q of done){
      forceAdd(q.id,1);G.stats.crafted++;G.questFlags.crafted=(G.questFlags.crafted||0)+1;
      toast('✅ Готово: '+q.icon+' '+q.name,'gold');SFX.craft();
      if(q.id==='laser' ){}
      if(q.id==='revolver'||q.id==='gravgun'||q.id==='katana'||q.id==='acoustic'||q.id==='holo')setWeapon(q.id);
      refreshEquip();updateQuest();
    }
    renderInv();
  }
  renderCraftQueue();
}
function renderCraftQueue(){
  const box=$('craftQueue');ensureDyn();
  if(!G.craftQueue.length){box.innerHTML='';return;}
  box.innerHTML=G.craftQueue.map(q=>'<div class="cq"><span>'+q.icon+' '+q.name+'</span><span>'+Math.max(0,q.t).toFixed(0)+'с</span></div><div class="bar"><div class="fill en" style="width:'+clamp(100-q.t/q.total*100,0,100)+'%"></div></div>').join('');
}
function renderHotbar(){
  const p=G.player,bar=$('hotbar');bar.innerHTML='';
  const ids=Object.keys(p.inv).filter(k=>p.inv[k]>0);
  // сначала оружие по порядку клавиш
  const order=['blaster','acoustic','holo','revolver','gravgun','katana'];
  ids.sort((a,b)=>{const ia=order.indexOf(a),ib=order.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib);});
  const show=Math.max(15,maxSlots());
  for(let i=0;i<show;i++){
    const id=ids[i],el=document.createElement('div');el.className='slot'+(id?'':' empty')+((id&&p.weapon===id)?' sel':'');
    if(id){const d=getDef(id);el.innerHTML=(order.includes(id)?'<span class="key">'+(order.indexOf(id)+1)+'</span>':'')+d.icon+'<small>×'+p.inv[id]+'</small>';el.title=d.name+' — '+d.desc;el.onclick=()=>{useItem(id);renderHotbar();};}
    else el.textContent='·';
    bar.appendChild(el);
    if(i>=14&&i>=ids.length-1&&ids.length>=15)break;
  }
}

/* ---------- Строительство: панель и постановка ---------- */
function buildingDims(def,rot){return rot?{w:def.h,h:def.w}:{w:def.w,h:def.h};}
function renderBuild(){
  const tabs=$('buildTabs');tabs.innerHTML='';
  for(const c of BUILD_CATS){const b=document.createElement('button');b.textContent=c;b.className=c===buildCat?'on':'';b.onclick=()=>{buildCat=c;SFX.ui();renderBuild();};tabs.appendChild(b);}
  const list=$('buildList');list.innerHTML='';
  for(const d of BUILDS.filter(x=>x.cat===buildCat)){
    const el=document.createElement('div');el.className='buildItem'+(buildSel===d.id?' sel':'');
    let extra='';
    if(d.herm)extra+=' 🔒 герметична';
    if(d.e)extra+=' · '+d.e+' эл/сек';
    if(d.gen)extra+=' · +'+d.gen+' эл/сек';
    if(d.cap)extra+=' · '+d.cap+' эл';
    if(d.light)extra+=' · свет '+Math.round(d.light/10)+' м';
    el.innerHTML='<div class="ic">'+d.icon+'</div><div class="inf"><div class="nm">'+d.name+'</div><div class="ds">'+d.desc+extra+'</div><div class="cost">'+costText(d.cost)+' · ⏱ '+(d.time*BUILD_TIME_SCALE).toFixed(0)+' сек · ❤️ '+d.hp+' ХП</div></div>';
    const btn=document.createElement('button');btn.textContent=buildSel===d.id?'Выбрано ✓':'Ставить';
    btn.disabled=!canAfford(d.cost);
    btn.onclick=()=>{buildSel=buildSel===d.id?null:d.id;demolishMode=false;$('demolishBtn').classList.remove('on');SFX.ui();renderBuild();if(buildSel)toast('🏗️ '+d.name+': клик в мире — поставить, R — повернуть, ПКМ — отмена');};
    el.appendChild(btn);list.appendChild(el);
  }
  $('buildInfo').innerHTML=buildSel?('<b>'+BUILD_MAP[buildSel].name+'</b> — кликайте в мир. Питание: сети от модуля «Горизонт-7» и распределительных щитков (радиус ~850 пкс). Станции добычи ставятся на залежи.<br>'):'Выберите постройку и кликайте в мир. ЛКМ — поставить (стены можно тянуть), ПКМ/Esc — отмена, R — повернуть.';
}
function hubNear(x,y){for(const b of G.buildings){if(b.type==='lander'||b.type==='distrib'){if(Math.hypot(b.x-x,b.y-y)<850)return true;}}return false;}
function nearestNode(x,y,types,maxD){
  let best=null,bd=maxD||170;
  for(const n of G.nodes){if(types.includes(n.type)){const d=dist(x,y,n.x,n.y);if(d<bd){bd=d;best=n;}}}
  return best;
}
function placementAt(wx,wy){
  if(!buildSel)return null;
  const def=BUILD_MAP[buildSel];let x,y;
  const snapGrid=(def.w%40===0&&def.h%40===0)||['wall','wallH','glassW','floorH','door'].includes(def.kind);
  if(snapGrid){x=Math.round((wx-20)/40)*40+20;y=Math.round((wy-20)/40)*40+20;}
  else if(def.kind==='doorH'&&def.h===80){x=Math.round((wx-20)/40)*40+20;y=Math.round((wy-40)/80)*80+40;}
  else{x=Math.round(wx/20)*20;y=Math.round(wy/20)*20;}
  const dims=buildingDims(def,buildRot);const w=dims.w,h=dims.h;
  let ok=true,reason='';
  if(x-w/2<30||y-h/2<30||x+w/2>WORLD.w-30||y+h/2>WORLD.h-30){ok=false;reason='За пределами карты';}
  if(!canAfford(def.cost)){ok=false;reason='Не хватает ресурсов';}
  const isFloor=!!def.floor;
  for(const b of G.buildings){
    const bd=BUILD_MAP[b.type];const bFloor=bd?!!bd.floor:(b.type==='lander'?false:false);
    const overlap=Math.abs(x-b.x)<(w+b.w)/2-4&&Math.abs(y-b.y)<(h+b.h)/2-4;
    if(!overlap)continue;
    if(isFloor&&bFloor){ok=false;reason='Здесь уже есть пол/объект';break;}
    if(!isFloor&&!bFloor){ok=false;reason='Здесь уже стоит постройка';break;}
  }
  // глубокая вода
  const deep=Math.pow((x-3320)/(920*0.6),2)+Math.pow((y-2020)/(660*0.6),2)<1;
  if(deep&&!['sandfilter','found','floorH'].includes(def.id)){ok=false;reason='Глубокая вода';}
  // станции добычи — на залежи
  const nodeReq={drill:['stone','thermal','radsand'],separator:['metal'],extractor:['crystal'],sandfilter:['sand'],icedrill:['ice']};
  if(nodeReq[def.id]&&!nearestNode(x,y,nodeReq[def.id],180)){ok=false;reason='Нужно ставить на залежи: '+nodeReq[def.id].map(t=>RES[t].name).join('/');}
  const needsPower=def.e>0||def.gen||def.prod;
  const warn=needsPower&&!hubNear(x,y)?'Нет сети! Поставьте распределительный щиток рядом (цепочку).':'';
  if(!canAfford(def.cost)){ok=false;if(!reason)reason='Не хватает ресурсов';}
  return {def,x,y,w,h,ok:ok&&canAfford(def.cost),reason,warn};
}
function placeBuilding(pl){
  if(!pl||!pl.ok)return false;
  if(!canAfford(pl.def.cost)){toast('Не хватает ресурсов','bad');SFX.alarm();return false;}
  payCost(pl.def.cost);
  const b={uid:nextUid++,type:pl.def.id,x:pl.x,y:pl.y,w:pl.w,h:pl.h,rot:buildRot%2,hp:Math.ceil(pl.def.hp*0.3),maxHp:pl.def.hp,
    built:0,buildTime:Math.max(1,pl.def.time*BUILD_TIME_SCALE),mode:(pl.def.prod&&pl.def.prod.modes)?pl.def.prod.mode:null,
    buffer:{},timer:0,fuelT:0,active:false,powered:false,isOpen:false,openAnim:0,openManual:false,storage:{},alarmT:0,noPower:false};
  G.buildings.push(b);G.hermDirty=true;SFX.build();
  spawnParts(pl.x,pl.y,'#ffd24d',10,120);
  return true;
}
function refundCost(b,factor){
  const def=BUILD_MAP[b.type];if(!def)return;
  for(const k in def.cost){const n=Math.floor(def.cost[k]*factor);if(n>0)forceAdd(k,n);}
}
function demolishBuilding(b,silent){
  if(b.type==='lander'){if(!silent)toast('Модуль «Горизонт-7» нельзя демонтировать','bad');return false;}
  const f=hasItem('multitool')?0.75:0.5;
  refundCost(b,f);
  G.buildings=G.buildings.filter(x=>x!==b);
  if(selectedBuilding===b){selectedBuilding=null;$('inspectPanel').classList.add('hidden');}
  G.hermDirty=true;if(!silent){toast('Демонтировано, возвращено ~'+Math.round(f*100)+'% ресурсов');SFX.build();}
  return true;
}
/* ---------- Инспектор объектов ---------- */
function prodDesc(def,b){
  if(!def||!def.prod)return '';
  const p=def.prod;
  if(p.modes){const m=p.modes[b.mode||p.mode];return 'Режим: <b>'+(RES[m.out]?RES[m.out].name:m.out)+'</b> ← '+Object.entries(m.inp).map(([k,v])=>RES[k].name+' ×'+v).join(', ');}
  if(p.node)return 'Добывает: <b>'+RES[p.out].name+'</b> с залежи рядом (нужна энергия).';
  if(p.inp)return 'Производит: <b>'+RES[p.out].name+' ×'+(p.outN||1)+'</b> ← '+Object.entries(p.inp).map(([k,v])=>RES[k].name+' ×'+v).join(', ');
  return 'Перерабатывает туши мобов в <b>'+RES[p.out].name+'</b>.';
}
function openInspector(b){
  selectedBuilding=b;ensureDyn();
  const def=BUILD_MAP[b.type];
  const name=b.type==='lander'?'🚀 Модуль «Горизонт-7»':(def?def.icon+' '+def.name:b.type);
  $('inspectTitle').textContent=name;
  let html='';
  html+='<div class="statLine"><span>Прочность</span><b>'+Math.ceil(b.hp)+' / '+b.maxHp+'</b></div>';
  if(b.built<1)html+='<div class="statLine"><span>Строительство</span><b>'+Math.round(b.built*100)+'%</b></div>';
  if(def){
    if(def.e)html+='<div class="statLine"><span>Потребление</span><b>'+def.e+' эл/сек (приоритет '+def.prio+')</b></div>';
    if(def.gen)html+='<div class="statLine"><span>Генерация</span><b>+'+def.gen+' эл/сек</b></div>';
    if(def.cap)html+='<div class="statLine"><span>Ёмкость</span><b>'+def.cap+' эл</b></div>';
    if(def.herm)html+='<div class="statLine"><span>Герметичность</span><b>Да 🔒</b></div>';
    html+='<div class="statLine"><span>Питание</span><b>'+((b.active||def.e===0&&b.built>=1)?'🟢 работает':'🔴 нет сети/не построено')+'</b></div>';
  }
  if(b.type==='lander')html+='<p class="hint">Аварийный генератор +40 эл/сек и хаб сети (радиус 850). Вокруг — разбитые корабли: металл и камень на поверхности, сундуки с припасами [E]. Красный обелиск — северо-восточнее.</p>';
  if(def&&def.prod){
    html+='<p class="hint">'+prodDesc(def,b)+'</p>';
    if(def.prod.modes){
      html+='<div class="modeBtns">'+Object.entries(def.prod.modes).map(([k,m])=>'<button data-mode="'+k+'" class="'+((b.mode||def.prod.mode)===k?'on':'')+'">▶ '+RES[m.out].name+'</button>').join('')+'</div>';
    }
    const bufN=Object.values(b.buffer).reduce((s,v)=>s+v,0);
    html+='<div class="statLine"><span>Цикл</span><b>'+Math.ceil((def.prod.cycle*CRAFT_TIME_SCALE-b.timer))+' сек</b></div>';
    html+='<div class="statLine"><span>В буфере</span><b>'+bufN+' предм.</b></div>';
    html+='<button class="actBtn" id="inspCollect" '+(bufN?'':'disabled')+'>📦 Забрать из буфера</button>';
    if(def.kind==='processor')html+='<p class="hint">Туш в очереди: '+G.corpseQueue+'. Убивайте мобов рядом (150 м) — переработчик работает сам.</p>';
  }
  if(def&&(def.kind==='thermalG'||def.kind==='radioG')){
    const fuel=def.fuel;html+='<div class="statLine"><span>Топливо в рюкзаке</span><b>'+RES[fuel].name+' ×'+invCount(fuel)+'</b></div><p class="hint">Генератор сам расходует 1 единицу топлива в час игрового времени (≈150 сек). Если топлива нет — генерации нет.</p>';
  }
  if(def&&def.kind==='o2gen')html+='<p class="hint">Расходует водяной лёд из рюкзака (1 ед. за ~3 мин). Льда в рюкзаке: '+invCount('ice')+'.</p>';
  if(def&&def.kind==='co2f')html+='<p class="hint">Расходует фильтрующие элементы из рюкзака. Сейчас: '+invCount('filterEl')+'.</p>';
  if(def&&def.kind==='condenser')html+='<div class="statLine"><span>В буфере</span><b>'+(b.buffer.ice||0)+' льда</b></div><button class="actBtn" id="inspCollect2">📦 Забрать лёд</button>';
  if(def&&def.kind==='chest'){
    if(!b.storage)b.storage={};
    html+='<p class="hint">Сундук: открыть можно в любом месте (только владелец). Клик — переместить 1 шт.</p>';
    html+='<div class="storageGrid">';
    const allIds=new Set([...Object.keys(b.storage),...Object.keys(G.player.inv).filter(k=>RES[k])]);
    for(const id of allIds){
      const d=getDef(id);
      html+='<div class="cellItem">'+d.icon+' '+d.name+'<br>🧰 '+(b.storage[id]||0)+' · 🎒 '+invCount(id)+'<br><button data-take="'+id+'">← Взять</button><button data-put="'+id+'">Положить →</button></div>';
    }
    html+='</div>';
  }
  if(def&&def.kind==='bed')html+='<button class="actBtn gold" id="inspSleep">🛏️ Спать (нужна гермозона)</button>';
  if(def&&def.kind==='repairSt')html+='<button class="actBtn" id="inspRepair">🩹 Ремонтировать скафандр (10 сек, 100 эл сети)</button>';
  if(def&&def.door&&def.manual)html+='<button class="actBtn" id="inspHatch">'+(b.openManual?'🔒 Закрыть люк':'🔓 Открыть люк')+'</button>';
  if(hasItem('welder')&&b.type!=='lander')html+='<button class="actBtn" id="inspWeld">⚡ Сварка: +50 ХП конструкции (10 эл скафандра)</button>';
  if(b.type!=='lander')html+='<button class="actBtn danger" id="inspDemolish">🗑️ Демонтировать (возврат '+(hasItem('multitool')?'75':'50')+'%)</button>';
  $('inspectBody').innerHTML=html;
  $('inspectPanel').classList.remove('hidden');
  const bind=(id,fn)=>{const el=$(id);if(el)el.onclick=()=>{fn();};};
  bind('inspCollect',()=>{collectBuffer(b);});
  bind('inspCollect2',()=>{collectBuffer(b);});
  bind('inspSleep',()=>{trySleep(b);});
  bind('inspRepair',()=>{startRepair(b);});
  bind('inspHatch',()=>{b.openManual=!b.openManual;SFX.ui();openInspector(b);});
  bind('inspWeld',()=>{if(G.player.energy<10){toast('Нет энергии','bad');return;}G.player.energy-=10;b.hp=clamp(b.hp+50,0,b.maxHp);SFX.melee();spawnParts(b.x,b.y,'#8ef',14,160);openInspector(b);});
  bind('inspDemolish',()=>{demolishBuilding(b);});
  document.querySelectorAll('#inspectBody [data-mode]').forEach(btn=>btn.onclick=()=>{b.mode=btn.dataset.mode;b.timer=0;SFX.ui();openInspector(b);});
  document.querySelectorAll('#inspectBody [data-put]').forEach(btn=>btn.onclick=()=>{const id=btn.dataset.put;if(removeItem(id,1)){b.storage[id]=(b.storage[id]||0)+1;SFX.ui();}openInspector(b);});
  document.querySelectorAll('#inspectBody [data-take]').forEach(btn=>btn.onclick=()=>{const id=btn.dataset.take;if((b.storage[id]||0)>0){b.storage[id]--;if(!b.storage[id])delete b.storage[id];forceAdd(id,1);SFX.ui();}openInspector(b);});
}
function collectBuffer(b){
  let got=0;
  for(const k in b.buffer){let n=b.buffer[k];while(n>0){if(!addItem(k,1,true))break;b.buffer[k]--;got++;n--;}}
  for(const k in b.buffer)if(b.buffer[k]<=0)delete b.buffer[k];
  if(got>0){toast('📦 Забрано предметов: '+got);SFX.pickup();}else toast('Буфер пуст или рюкзак полон','bad');
  openInspector(b);renderHotbar();
}
function startRepair(b){
  if(G.player.dead)return;
  if(G.baseE.stored<100){toast('В сети нет 100 эл для ремонта. Нужна батарея/генератор.','bad');return;}
  G.channel={kind:'repair',t:0,total:10,b,label:'Ремонт скафандра…'};$('inspectPanel').classList.add('hidden');toast('🩹 Ремонт: стойте рядом 10 сек…');
}
function trySleep(b){
  const p=G.player;
  if(p.dead)return;
  const nearEnemy=G.mobs.some(m=>m.hp>0&&dist(m.x,m.y,p.x,p.y)<320&&m.aggro);
  if(nearEnemy){toast('⚠️ Рядом враги! Сначала разберитесь с ними.','bad');return;}
  if(!G.herm.inside){toast('🛏️ Кровать работает только в герметичной зоне (герметичные стены + O2 генератор + фильтр CO₂).','bad');return;}
  $('inspectPanel').classList.add('hidden');
  const healAmt=Math.min(400,p.maxHp-p.hp);
  p.hp=clamp(p.hp+healAmt,0,p.maxHp);
  p.food=clamp(p.food-50,0,p.maxFood);p.water=clamp(p.water-50,0,p.maxWater);
  p.o2=p.maxO2;
  toast('😴 Вы поспали в гермозоне: +'+Math.round(healAmt)+' ХП, ночь пропущена');
  advanceToMorning();
}
function advanceToMorning(){
  G.cycleT=0.02;startNewDay();
}
function renderJournal(){
  $('journalBody').innerHTML=G.journal.slice().reverse().map(j=>'<div class="journalEntry"><h3>'+j.title+'</h3><p>'+j.text+'</p></div>').join('')||'<p>Пусто.</p>';
}
function renderTrade(){
  const body=$('tradeBody');
  if(!G.trader){body.innerHTML='<p>Торгового корабля нет. Он прилетает каждые 5 дней (нужен радиопередатчик для связи).</p>';return;}
  let html='<p class="hint">🚀 Корабль приземлился рядом. Обмен по курсу экипажа:</p>';
  G.trader.offers.forEach((o,i)=>{
    html+='<div class="recipe"><div class="ic">🔁</div><div class="inf"><div class="nm">'+getDef(o.give).icon+' '+getDef(o.give).name+' ×'+o.gn+' → '+getDef(o.get).icon+' '+getDef(o.get).name+' ×'+o.en+'</div><div class="ds">У вас: '+getDef(o.give).name+' ×'+invCount(o.give)+'</div></div><button data-trade="'+i+'" '+(invCount(o.give)>=o.gn?'':'disabled')+'>Обменять</button></div>';
  });
  body.innerHTML=html;
  body.querySelectorAll('[data-trade]').forEach(btn=>btn.onclick=()=>{
    const o=G.trader.offers[+btn.dataset.trade];
    if(invCount(o.give)>=o.gn){removeItem(o.give,o.gn);forceAdd(o.get,o.en);toast('🔁 Обмен выполнен!');SFX.craft();renderTrade();renderInv();renderHotbar();}
  });
}

/* ---------- Время, энергия, станции, герметика ---------- */
function hourOfDay(){return (6+G.cycleT*24)%24;}
function sunFactor(){const h=hourOfDay();if(h<6||h>20)return 0;return clamp(Math.sin((h-6)/14*Math.PI),0,1);}
function nightFactor(){const h=hourOfDay();if(h>=20||h<5)return 1;if(h>=19)return h-19;if(h<6)return 1-(h-5);return 0;}
function isNight(){return nightFactor()>0.5;}
function updateEnergy(dt){
  if(G.energyT===undefined)G.energyT=0;
  G.energyT+=dt;if(G.energyT<0.25)return;
  const step=G.energyT;G.energyT=0;
  if(G.baseE.empT>0)G.baseE.empT=Math.max(0,G.baseE.empT-step);
  const sun=sunFactor();let gen=0;
  let cap=500,outMax=0;
  for(const b of G.buildings){
    const def=BUILD_MAP[b.type];
    if(b.type==='lander'){if(b.built>=1)gen+=40;b.active=b.built>=1;b.powered=b.active;continue;}
    if(!def)continue;
    if(def.cap&&b.built>=1&&hubNear(b.x,b.y)){cap+=def.cap;outMax+=def.out||0;}
    if(def.gen&&b.built>=1){
      const connected=hubNear(b.x,b.y);
      if(def.fuel){
        if(b.fuelLeft===undefined)b.fuelLeft=0;
        if(b.fuelLeft>0){b.fuelLeft-=step;if(b.fuelLeft<=0&&invCount(def.fuel)>0){removeItem(def.fuel,1);b.fuelLeft=150;}}
        else if(invCount(def.fuel)>0){removeItem(def.fuel,1);b.fuelLeft=150;}
        b.active=connected&&b.fuelLeft>0;b.powered=b.active;
        if(b.active)gen+=def.gen;
      }else{
        b.active=connected;b.powered=connected;if(connected)gen+=def.gen*sun;
      }
      continue;
    }
    if(!def.e&&!def.prod){b.active=b.built>=1;b.powered=b.active;}
    if(b.kind==='processor'){b.active=b.built>=1;b.powered=true;}
  }
  // потребители по приоритетам: 1 жизнь, 2 шлюзы, 3 связь, 4 станции, 5 свет, 6 прочее
  const consumers=G.buildings.filter(b=>{const d=BUILD_MAP[b.type];return d&&d.e>0&&b.built>=1&&hubNear(b.x,b.y);}).sort((a,b2)=>(BUILD_MAP[a.type].prio||6)-(BUILD_MAP[b2.type].prio||6));
  for(const b of G.buildings){const d=BUILD_MAP[b.type];if(d&&d.e>0&&b.built>=1&&!hubNear(b.x,b.y)){b.active=false;b.powered=false;}}
  let remGen=G.baseE.empT>0?0:gen;
  let remBatt=outMax;
  let genUsed=0,battDraw=0,demand=0;
  for(const b of consumers){
    const def=BUILD_MAP[b.type];demand+=def.e;
    const fromGen=Math.min(def.e,remGen);
    const fromBatt=def.e-fromGen;
    if(fromBatt<=remBatt+0.001){
      b.active=true;b.powered=true;remGen-=fromGen;remBatt-=fromBatt;genUsed+=fromGen;battDraw+=fromBatt;
    }else{b.active=false;b.powered=false;}
  }
  G.baseE.cap=cap;G.baseE.gen=gen;G.baseE.demand=demand;G.baseE.outMax=outMax;
  G.baseE.stored=clamp(G.baseE.stored,0,cap);
  const surplus=(G.baseE.empT>0?0:gen)-genUsed;
  if(surplus>0&&(G.baseE.empT<=0))G.baseE.stored=clamp(G.baseE.stored+surplus*step,0,cap);
  if(battDraw>0)G.baseE.stored=clamp(G.baseE.stored-battDraw*step,0,cap);
  // распределительные щитки: не более 10 потребителей в радиусе одного щитка (мягкое предупреждение)
  G.baseE.overloaded=false;
  for(const b of G.buildings){if(b.type==='distrib'&&b.built>=1){const n=consumers.filter(c=>dist(c.x,c.y,b.x,b.y)<850).length;if(n>10)G.baseE.overloaded=true;}}
}
function bufferTotal(b){return Object.values(b.buffer||{}).reduce((s,v)=>s+v,0);}
function updateStations(dt){
  if(!G.tempNoises)G.tempNoises=[];
  for(const b of G.buildings){
    const def=BUILD_MAP[b.type];if(!def)continue;
    // строительство
    if(b.built<1){
      const before=b.hp;
      b.built=clamp(b.built+dt/Math.max(0.1,b.buildTime),0,1);
      b.hp=clamp(b.hp+b.maxHp*(dt/Math.max(0.1,b.buildTime))*0.7,0,b.maxHp);
      if(b.built>=1&&!b.counted){b.counted=true;b.hp=b.maxHp;G.stats.built++;log('🏗️ Построено: '+def.name,'good');updateQuest();}
      continue;
    }
    // сигнализация отвлекает мобов
    if(def.kind==='alarm'&&b.active){
      b.alarmT=(b.alarmT||0)+dt;
      if(b.alarmT>8){b.alarmT=0;G.tempNoises.push({x:b.x,y:b.y,t:3,r:800});for(const m of G.mobs){if(m.hp>0&&dist(m.x,m.y,b.x,b.y)<800){m.targetMode='point';m.pointX=b.x;m.pointY=b.y;m.noiseInvestT=3;}}}
    }
    if(def.kind==='condenser'&&b.active){
      b.fuelT=(b.fuelT||0)+dt;
      if(b.fuelT>120){b.fuelT=0;b.buffer.ice=(b.buffer.ice||0)+1;}
    }
    if(def.kind==='o2gen'&&b.active){
      b.fuelT=(b.fuelT||0)+dt;
      if(b.fuelT>180){b.fuelT=0;if(invCount('ice')>0)removeItem('ice',1);b.waterShort=invCount('ice')<=0;}
    }
    if(def.kind==='co2f'&&b.active){
      b.fuelT=(b.fuelT||0)+dt;
      if(b.fuelT>240){b.fuelT=0;if(invCount('filterEl')>0)removeItem('filterEl',1);b.filterShort=invCount('filterEl')<=0;}
    }
    if(!def.prod)continue;
    if(def.prod&&def.e>0&&!b.active)continue;
    if(def.kind==='processor'&&b.built<1)continue;
    if(bufferTotal(b)>=20){b.timer=0;continue;}
    // рецепт
    let inp=null,out=null,outN=1,node=null,nodeTypes=null;
    const p=def.prod;
    if(p.modes){const m=p.modes[b.mode||p.mode];inp=m.inp;out=m.out;}
    else if(p.node){
      nodeTypes=def.id==='drill'?['stone','thermal','radsand']:[p.node];
      node=nearestNode(b.x,b.y,nodeTypes,190);
      if(!node||node.amt<=0){b.timer=0;b.cycling=false;continue;}
      out=node.type;
    }else if(p.inp){inp=p.inp;out=p.out;outN=p.outN||1;}
    else{out=p.out;}
    if(inp&&!b.cycling){
      if(canAfford(inp))b.cycling=true;else{b.timer=0;continue;}
    }
    b.timer+=dt;
    const cycle=p.cycle*CRAFT_TIME_SCALE;
    if(b.timer>=cycle){
      b.timer=0;
      if(def.kind==='processor'){
        if(G.corpseQueue<=0)continue;G.corpseQueue--;
      }else if(inp){
        if(!canAfford(inp)){b.cycling=false;continue;}payCost(inp);
      }else if(node){
        if(node.amt<=0){b.cycling=false;continue;}
        node.amt--;node.nextAt=G.simTime+150;
        if(def.id==='drill')out=node.type;
      }
      b.cycling=false;
      b.buffer[out]=(b.buffer[out]||0)+outN;
      spawnParts(b.x,b.y-10,'#8ef',4,70);
    }
  }
  // временные шумы (сигнализации)
  for(const n of G.tempNoises)n.t-=dt;
  G.tempNoises=G.tempNoises.filter(n=>n.t>0);
}
function updateDoors(){
  const p=G.player;
  for(const b of G.buildings){
    const def=BUILD_MAP[b.type];if(!def||!def.door)continue;
    if(def.manual){b.isOpen=!!b.openManual;}
    else{
      const poweredOk=!def.e||b.active;
      const d=dist(p.x,p.y,b.x,b.y);
      b.isOpen=poweredOk&&d<Math.max(b.w,b.h)*0.9+46;
      if(b.isOpen&&def.e&&b.active&&Math.random()<0.002)G.player.energy=clamp(G.player.energy-0,0,G.player.maxEnergy);
    }
    b.openAnim=lerp(b.openAnim||0,b.isOpen?1:0,0.25);
  }
}
function computeHermetic(dt){
  if(G.hermT===undefined)G.hermT=0;G.hermT+=dt;if(G.hermT<1)return;G.hermT=0;
  const p=G.player;
  const CS=40,RAD=900;
  const gx0=Math.floor((p.x-RAD)/CS),gx1=Math.floor((p.x+RAD)/CS),gy0=Math.floor((p.y-RAD)/CS),gy1=Math.floor((p.y+RAD)/CS);
  const blocked=new Map();
  const key=(x,y)=>x+','+y;
  for(const b of G.buildings){
    const def=BUILD_MAP[b.type];if(!def)continue;
    const isSealDef=def.herm;
    if(!isSealDef)continue;
    const x0=Math.floor((b.x-b.w/2)/CS),x1=Math.floor((b.x+b.w/2-1)/CS),y0=Math.floor((b.y-b.h/2)/CS),y1=Math.floor((b.y+b.h/2-1)/CS);
    for(let gx=x0;gx<=x1;gx++)for(let gy=y0;gy<=y1;gy++){
      let bl=false;
      if(def.kind==='wallH'||def.kind==='glassW')bl=true;
      else if(def.door&&!b.isOpen)bl=true;
      else if(def.door&&b.isOpen)bl=false;
      else bl=false;
      if(bl)blocked.set(key(gx,gy),true);
    }
  }
  const isBlocked=(gx,gy)=>blocked.has(key(gx,gy));
  const visited=new Set();const q=[];
  const push=(x,y)=>{if(x<gx0||x>gx1||y<gy0||y>gy1)return;const k=key(x,y);if(!visited.has(k)&&!isBlocked(x,y)){visited.add(k);q.push([x,y]);}};
  for(let gx=gx0;gx<=gx1;gx++){push(gx,gy0);push(gx,gy1);}
  for(let gy=gy0;gy<=gy1;gy++){push(gx0,gy);push(gx1,gy);}
  while(q.length){const [x,y]=q.pop();push(x+1,y);push(x-1,y);push(x,y+1);push(x,y-1);}
  const pcx=Math.floor(p.x/CS),pcy=Math.floor(p.y/CS);
  const inside=!visited.has(key(pcx,pcy))&&!isBlocked(pcx,pcy);
  let cells=0;
  const interior=new Set();
  if(inside){
    const qq=[[pcx,pcy]];const seen=new Set([key(pcx,pcy)]);
    while(qq.length){const [x,y]=qq.pop();interior.add(key(x,y));const nb=[[x+1,y],[x-1,y],[x,y+1],[x,y-1]];
      for(const [nx,ny] of nb){const k=key(nx,ny);if(!seen.has(k)&&nx>=gx0&&nx<=gx1&&ny>=gy0&&ny<=gy1&&!visited.has(k)&&!isBlocked(nx,ny)){seen.add(k);qq.push([nx,ny]);}}}
    cells=interior.size;
    // все закрытые объёмы в радиусе (для утечек)
    for(let gx=gx0;gx<=gx1;gx++)for(let gy=gy0;gy<=gy1;gy++){const k=key(gx,gy);if(!visited.has(k)&&!isBlocked(gx,gy))interior.add(k);}
  }
  G.hermCells=interior;
  G.herm.inside=inside;G.herm.cells=cells;
  const hasKind=(kind)=>G.buildings.some(b=>{const d=BUILD_MAP[b.type];if(!d||d.kind!==kind||!b.active)return false;const cx=Math.floor(b.x/CS),cy=Math.floor(b.y/CS);return interior.has(key(cx,cy))||dist(b.x,b.y,p.x,p.y)<260;});
  G.herm.hasO2=hasKind('o2gen');G.herm.hasFilter=hasKind('co2f');
  // утечка: открытая гермодверь в закрытой зоне + есть датчик давления
  if(inside&&(G.hermAlarmT===undefined||G.time>G.hermAlarmT)){
    const sensor=G.buildings.some(b=>b.type==='pressSens'&&b.active);
    const openDoor=G.buildings.some(b=>{const d=BUILD_MAP[b.type];return d&&d.door&&d.herm&&b.isOpen&&dist(b.x,b.y,p.x,p.y)<700;});
    if(sensor&&openDoor){log('🚨 Датчик давления: гермозона открыта — давление падает!','bad');SFX.alarm();G.hermAlarmT=G.time+12;}
  }
}
/* ---------- Дни и события бесконечного режима ---------- */
function startNewDay(){
  G.day++;G.stats.days=G.day-1;
  const best=+(storeGet('dsm_best_day')||0);
  if(G.day>best)storeSet('dsm_best_day',G.day);
  banner('🌅 День '+G.day+(G.day===101?' — ДОСТИЖЕНИЕ: секретный крафт открыт! 🤖':''),5000);
  log('🌅 Наступил день '+G.day+'. Сложность мобов: '+Math.round(mobScaleHp()*100)+'% от базовой.','story');
  // залежи обновляются каждые 3 дня
  if(G.day%3===0){for(const n of G.nodes){if(!n.temp){n.amt=n.max;n.nextAt=0;}}log('⛏️ Залежи на карте обновились (каждые 3 дня).','good');}
  // временные кристаллы исчезают
  G.nodes=G.nodes.filter(n=>!(n.temp&&G.simTime>n.expiresAt));
  rollDailyEvent();
  if(G.day%5===0)spawnTrader();
  else if(G.trader&&G.day>G.trader.despawnDay){G.trader=null;log('🚀 Торговый корабль улетел. Следующий — на 15-й день…');}
  // артефакт?
  if(G.artifactsFound.length<7&&(!G.artifactSpots||!G.artifactSpots.length)&&Math.random()<0.45)spawnArtifact();
  // золотой голем
  if(G.day>=3&&Math.random()<0.5){
    const f=ZONES.find(z=>z.id==='forest');
    const m=spawnMob(G,'goldgolem',f.cx+rnd(-400,400),f.cy+rnd(-250,250));
    G.mobs.push(m);log('🌟 В Лесу теней объявился ЗОЛОТОЙ ГОЛЕМ! Из него — легендарный сплав.','story');
  }
  if(G.day===101){toast('🤖 101 день! Секретный рецепт «Экзоскелет „Колосс"» открыт во вкладке крафта.','gold');SFX.obelisk();}
  updateQuest();
}
function rollDailyEvent(){
  if(G.day<2){G.event={kind:null,name:'',t:0};return;}
  const pool=[['none',22],['meteor',18],['crystal',15],['emp',15],['invasion',16],['anomaly',14]];
  let r=rnd(0,100),kind='none';
  for(const [k,w] of pool){r-=w;if(r<=0){kind=k;break;}}
  const p=G.player;
  if(kind==='meteor'){G.event={kind,name:'☄️ Метеоритный дождь',t:DAY_SECONDS};G.meteorT=6;banner('☄️ Метеоритный дождь! Падают редкие ресурсы… и боль');}
  else if(kind==='crystal'){G.event={kind,name:'💎 Кристаллический шторм',t:DAY_SECONDS};spawnTempCrystals();banner('💎 Кристаллический шторм: кристаллов стало очень много!');}
  else if(kind==='emp'){G.event={kind,name:'🧲 Электромагнитный импульс',t:DAY_SECONDS};G.baseE.empT=45;banner('🧲 ЭМП! Генераторы отключены на 45 сек — держите батареи!');}
  else if(kind==='invasion'){G.event={kind,name:'👹 Нашествие мобов',t:DAY_SECONDS};banner('👹 Нашествие мобов!');spawnWave(p.x,p.y,Math.min(6+G.day,18),null,'player');}
  else if(kind==='anomaly'){
    G.event={kind,name:'🌀 Аномалия',t:DAY_SECONDS};
    const z=ZONES[Math.floor(rnd(0,ZONES.length))];
    G.portal={x:z.cx+rnd(-250,250),y:z.cy+rnd(-180,180),t:DAY_SECONDS};
    if(inWater(G.portal.x,G.portal.y)){G.portal.x-=500;}
    const gm=spawnMob(G,G.day>=3?'goldgolem':'golem',G.portal.x+rnd(-120,120),G.portal.y+rnd(-120,120));G.mobs.push(gm);
    banner('🌀 Аномалия открылась в зоне «'+z.name+'» на 1 день!');log('🌀 Портал аномалии у зоны '+z.name+'. Рядом страж-голем. Внутри — артефакт и ресурсы.','story');
  }
  else{G.event={kind:null,name:'',t:0};}
  if(kind!=='none')log('📅 Событие дня: '+G.event.name,'bad');
}
function spawnTempCrystals(){
  const f=ZONES.find(z=>z.id==='forest');
  for(let i=0;i<18;i++){
    G.nodes.push({id:9000+Math.floor(rnd(0,1e6)),type:'crystal',x:f.cx+rnd(-600,600),y:f.cy+rnd(-420,420),amt:3,max:3,nextAt:0,seed:rnd(0,10),temp:true,expiresAt:G.simTime+DAY_SECONDS});
  }
}
function spawnArtifact(){
  const z=ZONES[Math.floor(rnd(0,ZONES.length))];
  let x=z.cx+rnd(-z.rx*0.5,z.rx*0.5),y=z.cy+rnd(-z.ry*0.5,z.ry*0.5);
  if(inWater(x,y)&&z.id!=='sea')y+=400;
  const id='art'+(G.artifactsFound.length+G.artifactSpots.length+1);
  G.artifactSpots.push({id,x,y});
  log('✨ Детектор аномалий фиксирует АРТЕФАКТ в зоне «'+z.name+'» (золотая точка на карте).','story');
}
function spawnTrader(){
  const p=G.player;let x=p.x+260,y=p.y-160,t=0;
  while((inWater(x,y)||x<120||y<120||x>WORLD.w-120||y>WORLD.h-120)&&t++<12){x=p.x+rnd(-360,360);y=p.y+rnd(-300,300);}
  x=clamp(x,120,WORLD.w-120);y=clamp(y,120,WORLD.h-120);
  const templates=[
    {give:'stone',gn:3,get:'alloy',en:1},{give:'metal',gn:4,get:'cell',en:2},{give:'sand',gn:6,get:'survival',en:2},
    {give:'slime',gn:5,get:'plastic',en:3},{give:'crystal',gn:3,get:'cell',en:4},{give:'ice',gn:5,get:'filterEl',en:2},
    {give:'alloy',gn:2,get:'legAlloy',en:1},{give:'radsand',gn:4,get:'thermal',en:2},{give:'stone',gn:10,get:'plastic',en:4},
    {give:'crystal',gn:5,get:'legAlloy',en:1},
  ];
  const offers=[];const used=new Set();
  while(offers.length<3){const t=templates[Math.floor(Math.random()*templates.length)];const k=t.get+t.give;if(used.has(k))continue;used.add(k);offers.push({...t});}
  if(!hasItem('radio'))log('🚀 Торговый корабль на орбите! Скрафтите радиопередатчик, чтобы торговать [Tab → Инструменты]. Корабль рядом с вами.','story');
  else log('🚀 Торговый корабль приземлился рядом! Подойдите и нажмите [E].','good');
  G.trader={x,y,landT:0,offers,despawnDay:G.day};banner('🚀 Торговый корабль прибыл! Ищите его рядом (метка на карте)');
}
function spawnWave(cx,cy,count,types,targetMode){
  const pool=types||['crab','golem','eagle','night'];
  for(let i=0;i<count;i++){
    if(G.mobs.filter(m=>m.hp>0).length>75)break;
    const a=rnd(0,Math.PI*2),d=rnd(430,720);
    let x=clamp(cx+Math.cos(a)*d,60,WORLD.w-60),y=clamp(cy+Math.sin(a)*d,60,WORLD.h-60);
    let type=pool[Math.floor(rnd(0,pool.length))];
    if(type==='shark'&&!inWater(x,y))type='crab';
    if(type==='eagle'&&zoneOf(x,y).id!=='sea'&&Math.random()<0.5)type='night';
    const m=spawnMob(G,type,x,y);
    m.targetMode=targetMode||'player';
    if(targetMode==='point'){m.pointX=cx;m.pointY=cy;m.noiseInvestT=8;}
    G.mobs.push(m);
  }
}

/* ---------- Ввод ---------- */
const keys={};const mouse={sx:innerWidth/2,sy:innerHeight/2,wx:0,wy:0,down:false,rdown:false};
const cam={x:760,y:1560};
let placingHeld=false,jumpQueued=false;
function panelOpen(id){return !$(id).classList.contains('hidden');}
function anyPanelOpen(){return panelOpen('invPanel')||panelOpen('inspectPanel')||panelOpen('journalPanel')||panelOpen('tradePanel')||panelOpen('helpPanel');}
function togglePanel(id,render){
  const el=$(id);const willOpen=el.classList.contains('hidden');
  ['invPanel','inspectPanel','journalPanel','tradePanel'].forEach(p=>{if(p!==id)$(p).classList.add('hidden');});
  el.classList.toggle('hidden',!willOpen);
  if(willOpen&&render)render();
  if(willOpen)SFX.ui();
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{$(b.dataset.close).classList.add('hidden');SFX.ui();});
window.addEventListener('mousemove',e=>{mouse.sx=e.clientX;mouse.sy=e.clientY;});
cv.addEventListener('mousedown',e=>{
  audio();
  if(!G||!G.started||G.paused||G.player.dead)return;
  if(e.button===0){
    mouse.down=true;
    if(buildSel){tryPlaceAtMouse();placingHeld=true;}
    else if(demolishMode){const b=buildingAtMouse();if(b)demolishBuilding(b);}
  }
  if(e.button===2){
    mouse.rdown=true;
    if(buildSel){buildSel=null;renderBuild();buildInfoUpdate();}
  }
});
window.addEventListener('mouseup',e=>{if(e.button===0){mouse.down=false;placingHeld=false;}if(e.button===2)mouse.rdown=false;});
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('wheel',e=>{
  if(!G||!G.started||anyPanelOpen())return;
  const order=['blaster','acoustic','holo','revolver','gravgun','katana'].filter(w=>w==='blaster'||hasItem(w));
  const i=order.indexOf(G.player.weapon);
  const ni=(i+(e.deltaY>0?1:-1)+order.length)%order.length;
  setWeapon(order[ni]);
},{passive:true});
function buildInfoUpdate(){if(buildSel)renderBuild();}
function buildingAt(wx,wy){
  // верхний по порядку — последний построенный
  for(let i=G.buildings.length-1;i>=0;i--){const b=G.buildings[i];if(Math.abs(wx-b.x)<=b.w/2&&Math.abs(wy-b.y)<=b.h/2)return b;}
  return null;
}
function buildingAtMouse(){return buildingAt(mouse.wx,mouse.wy);}
function tryPlaceAtMouse(){
  const pl=placementAt(mouse.wx,mouse.wy);
  if(!pl)return;
  if(!pl.ok){
    if(pl.reason&&G.time-(G.placeWarnT||0)>1.2){toast('🏗️ '+pl.reason,'bad');G.placeWarnT=G.time;}
    SFX.alarm();return;
  }
  if(placeBuilding(pl)&&pl.warn)toast('⚠️ '+pl.warn);
  G.hermT=0; // пересчитать герметику быстрее
}
window.addEventListener('keydown',e=>{
  if(e.code==='Tab'||e.code==='Space')e.preventDefault();
  if(keys[e.code])return;keys[e.code]=true;
  if(!G||!G.started){
    if(e.code==='Enter')startNewGame(false);
    return;
  }
  if(e.code==='Escape'){
    if(panelOpen('helpPanel')){$('helpPanel').classList.add('hidden');return;}
    if(buildSel){buildSel=null;renderBuild();return;}
    if(anyPanelOpen()||panelOpen('buildPanel')){['invPanel','inspectPanel','journalPanel','tradePanel','buildPanel'].forEach(p=>$(p).classList.add('hidden'));return;}
    togglePause();return;
  }
  if(G.paused||G.player.dead)return;
  switch(e.code){
    case 'KeyB':togglePanel('buildPanel',renderBuild);break;
    case 'Tab':togglePanel('invPanel',renderInv);break;
    case 'KeyJ':togglePanel('journalPanel',renderJournal);break;
    case 'KeyM':muted=!muted;$('btnSound').textContent=muted?'🔇':'🔊';toast(muted?'🔇 Звук выкл':'🔊 Звук вкл');break;
    case 'KeyF':G.player.flashlight=!G.player.flashlight;SFX.ui();break;
    case 'Space':jumpQueued=true;break;
    case 'KeyC':G.player.sneak=!G.player.sneak;break;
    case 'ControlLeft':case 'ControlRight':G.player.sneak=true;break;
    case 'KeyR':
      if(buildSel){buildRot=(buildRot+1)%2;SFX.ui();}
      else startReload();
      break;
    case 'KeyH':useItem('nano_paste');break;
    case 'KeyV':useItem('medkit');if(!hasItem('medkit'))useItem('regen');break;
    case 'KeyG':if(hasItem('decoy'))deployDecoy();else toast('Нет акустической приманки. Крафт: Инструменты.','bad');break;
    case 'KeyT':if(hasItem('flare'))deployFlare();else toast('Нет сигнальной ракеты. Крафт: Инструменты.','bad');break;
    case 'KeyX':doScanner();break;
    case 'Digit1':setWeapon('blaster');break;
    case 'Digit2':setWeapon(hasItem('acoustic')?'acoustic':'blaster');break;
    case 'Digit3':setWeapon(hasItem('holo')?'holo':'blaster');break;
    case 'Digit4':setWeapon(hasItem('revolver')?'revolver':'blaster');break;
    case 'Digit5':setWeapon(hasItem('gravgun')?'gravgun':'blaster');break;
    case 'Digit6':setWeapon(hasItem('katana')?'katana':'blaster');break;
    case 'KeyE':doInteract();break;
    case 'KeyP':togglePause();break;
  }
});
window.addEventListener('keyup',e=>{
  keys[e.code]=false;
  if(e.code==='ControlLeft'||e.code==='ControlRight')G&&(G.player.sneak=false);
});
function togglePause(force){
  if(!G||!G.started)return;
  const to=force!==undefined?force:!G.paused;
  G.paused=to;
  $('pauseScreen').classList.toggle('hidden',!to);
  if(to){$('pauseStats').innerHTML=statsHTML();SFX.ui();}
}
function getAmmo(w){
  const p=G.player;
  if(!p.weaponAmmo)p.weaponAmmo={};
  if(!p.weaponAmmo[w])p.weaponAmmo[w]={mag:WEAPONS[w].mag,reload:0};
  return p.weaponAmmo[w];
}
function startReload(){
  const p=G.player,w=WEAPONS[p.weapon];if(!w||w.mag>=900)return;
  const a=getAmmo(p.weapon);
  if(a.reload>0||a.mag>=w.mag)return;
  a.reload=w.reload;toast('🔄 Перезарядка '+w.name+'…');SFX.ui();
}
/* ---------- Взаимодействия ---------- */
function obeliskPos(k){return {red:{x:1020,y:1240},blue:{x:3450,y:2150},green:{x:3050,y:640}}[k];}
function getInteract(){
  const p=G.player;if(p.dead)return null;
  // торговец
  if(G.trader&&dist(p.x,p.y,G.trader.x,G.trader.y)<100)
    return {kind:'trader',label:hasItem('radio')?'Торговать с кораблём':'Торговец (нужен радиопередатчик)'};
  if(G.portal&&dist(p.x,p.y,G.portal.x,G.portal.y)<95)
    return {kind:'portal',label:'Войти в аномалию'};
  for(const a of (G.artifactSpots||[]))if(dist(p.x,p.y,a.x,a.y)<75)return {kind:'artifact',label:'Взять артефакт ✨',data:a};
  const tr=G.transmitter;
  if(dist(p.x,p.y,tr.x,tr.y)<130){
    if(!tr.built)return {kind:'transmitterRepair',label:'Починить передатчик «Орион» (3 сплава, 5 ячеек, 2 кристалла)'};
    if(tr.defending)return {kind:'transmitterInfo',label:'«Орион»: волна '+Math.min(tr.wave,5)+'/5 · '+Math.ceil(tr.hp)+' ХП'};
    if(tr.hp<1000)return {kind:'transmitterFix',label:'Дополнительно починить «Орион» (3 металла, 1 ячейка)'};
    if(G.questStage===6)return {kind:tr.armed?'transmitterStart':'transmitterArm',label:tr.armed?'⚠️ ЗАПУСТИТЬ ОБОРОНУ «ОРИОНА»!':'Зарядить «Орион» (в сети '+Math.floor(G.baseE.stored)+' / 2000 эл)'};
    return {kind:'transmitterInfo',label:'Передатчик «Орион» готов'};
  }
  for(const k of ['red','blue','green']){
    if(G.obelisk[k])continue;const o=obeliskPos(k);
    if(dist(p.x,p.y,o.x,o.y)<120)return {kind:'obelisk',key:k,label:'Активировать '({red:'Красный',blue:'Синий',green:'Зелёный'})[k]+' обелиск (50 эл, удерживайте позицию!)'};
  }
  for(const d of G.diaries)if(!d.done&&dist(p.x,p.y,d.x,d.y)<85)return {kind:'diary',label:'Читать дневник',data:d};
  for(const c of G.chests){
    if(dist(p.x,p.y,c.x,c.y)<90){
      const ready=!c.openedDay||(G.day-c.openedDay>=3);
      return ready?{kind:'chest',label:'Открыть сундук с припасами',data:c}:{kind:'chestEmpty',label:'Сундук пуст (обновление через '+(3-(G.day-c.openedDay))+' дн.)'};
    }
  }
  // здания рядом
  let best=null,bd=1e18;
  for(const b of G.buildings){
    const reach=Math.max(b.w,b.h)/2+55;
    const d=dist(p.x,p.y,b.x,b.y);
    if(d<reach&&d<bd){bd=d;best=b;}
  }
  if(best){
    const def=BUILD_MAP[best.type];
    const nm=best.type==='lander'?'Модуль «Горизонт-7»':(def?def.name:best.type);
    if(def&&def.door&&def.manual)return {kind:'hatch',label:(best.openManual?'Закрыть':'Открыть')+' люк',data:best};
    return {kind:'building',label:'Открыть: '+nm,data:best};
  }
  // залежи
  let bn=null;bd=1e18;
  for(const n of G.nodes){if(n.amt<=0)continue;const d=dist(p.x,p.y,n.x,n.y);if(d<bd){bd=d;bn=n;}}
  if(bn&&bd<95)return {kind:'node',label:'Добыть: '+RES[bn.type].name+' (держите E) · ×'+bn.amt,data:bn};
  return null;
}
function doInteract(){
  if(G.paused||G.player.dead)return;
  const it=getInteract();if(!it)return;
  const p=G.player;
  switch(it.kind){
    case 'trader':
      if(!hasItem('radio')){toast('📻 Нужен радиопередатчик (крафт: Инструменты). Корабль подождёт до завтра.','bad');SFX.alarm();return;}
      togglePanel('tradePanel',renderTrade);break;
    case 'portal':collectPortal();break;
    case 'artifact':collectArtifact(it.data);break;
    case 'transmitterRepair':{
      const cost={alloy:3,cell:5,crystal:2};
      if(!canAfford(cost)){toast('Не хватает: '+Object.entries(cost).filter(([k,v])=>invCount(k)<v).map(([k,v])=>RES[k].name+' ×'+v+' (у вас '+invCount(k)+')').join(', '),'bad');SFX.alarm();return;}
      payCost(cost);G.transmitter.built=true;G.transmitter.hp=1000;G.transmitter.armed=false;
      banner('🔧 «Орион» починен! Накопите 2000 эл в сети и возвращайтесь');SFX.craft();updateQuest();break;}
    case 'transmitterFix':{
      const cost={metal:3,cell:1};
      if(!canAfford(cost)){toast('Нужно 3 металла и 1 ячейка','bad');return;}
      payCost(cost);G.transmitter.hp=1000;toast('🔧 «Орион» полностью отремонтирован');SFX.craft();break;}
    case 'transmitterArm':
      if(G.baseE.stored<2000){toast('⚡ В аккумуляторах '+Math.floor(G.baseE.stored)+' / 2000 эл. Постройте среднюю/большую батарею и генераторы.','bad');SFX.alarm();return;}
      G.transmitter.armed=true;toast('⚠️ Питание подано! Нажмите [E] ещё раз — начнётся 5 волн обороны (ускоренное время)');SFX.alarm();break;
    case 'transmitterStart':startDefense();break;
    case 'transmitterInfo':toast('«Орион»: ХП '+Math.ceil(G.transmitter.hp)+'/1000. Сначала почините передатчик и накопите 2000 эл.');break;
    case 'obelisk':startObelisk(it.key);break;
    case 'diary':{
      it.data.done=true;G.journal.push({title:it.data.title,text:it.data.text});
      log(it.data.title+': '+it.data.text,'story');toast('📓 Найден дневник экипажа! [J] — журнал','gold');SFX.craft();break;}
    case 'chest':{
      const c=it.data;c.openedDay=G.day;let parts=[];
      for(const k in c.loot){if(addItem(k,c.loot[k],true))parts.push(getDef(k).name+' ×'+c.loot[k]);}
      spawnParts(c.x,c.y,'#ffd24d',16,140);toast('🧰 Сундук: '+(parts.join(', ')||'пусто'));SFX.pickup();invDirty=true;break;}
    case 'chestEmpty':toast('Сундук пуст. Припасы обновляются раз в 3 дня.');break;
    case 'hatch':it.data.openManual=!it.data.openManual;SFX.ui();G.hermT=0;break;
    case 'building':openInspector(it.data);break;
    case 'node':break; // добыча — удержанием E в updateChannels
  }
}
function startObelisk(k){
  const p=G.player;
  if(G.channel)return;
  if(p.energy<50){toast('Нужно 50 эл энергии скафандра','bad');return;}
  const o=obeliskPos(k);
  G.channel={kind:'obelisk',key:k,x:o.x,y:o.y,t:0,total:8,spawnedHalf:false,label:'Активация '+({red:'Красного',blue:'Синего',green:'Зелёного'})[k]+' обелиска…'};
  spawnWave(o.x,o.y,k==='green'?4:3,null,'player');
  log('🔺 Обелиск активируется! Мобы чуют энергию — защищайтесь, не покидайте точку!','bad');SFX.obelisk();
}
function completeObelisk(k){
  const p=G.player;p.energy-=50;G.obelisk[k]=true;G.hermT=0;
  const names={red:'Красный',blue:'Синий',green:'Зелёный'};const cols={red:'#ff5c5c',blue:'#57c7ff',green:'#6dff7a'};
  const o=obeliskPos(k);spawnParts(o.x,o.y,cols[k],50,320);
  banner('🔺 '+names[k]+' обелиск активирован! ('+[G.obelisk.red,G.obelisk.blue,G.obelisk.green].filter(Boolean).length+'/3)');
  SFX.obelisk();updateQuest();
  G.journal.push({title:'🔺 Активирован '+names[k]+' обелиск',text:'Обелиск загудел и вспыхнул светом. Вокруг стало спокойнее — мобы отступили. Осталось найти остальные.'});
}
function collectArtifact(a){
  G.artifactSpots=G.artifactSpots.filter(x=>x!==a);
  G.artifactsFound.push(a.id);
  const p=G.player;p.maxSuit+=25;p.suit=clamp(p.suit+25,0,p.maxSuit);
  banner('✨ Артефакт '+G.artifactsFound.length+'/7! +25 макс. ХП скафандра');
  toast('🌟 Вы нашли легендарный артефакт! Скафандр усилен.','gold');SFX.obelisk();
  spawnParts(a.x,a.y,'#ffd24d',30,240);
}
function collectPortal(){
  const pt=G.portal;G.portal=null;
  let parts=[];
  if(G.artifactsFound.length<7){
    const id='art'+(G.artifactsFound.length+1);G.artifactsFound.push(id);
    const p=G.player;p.maxSuit+=25;p.suit=clamp(p.suit+25,0,p.maxSuit);
    parts.push('Артефакт '+G.artifactsFound.length+'/7');
  }else{forceAdd('legAlloy',2);parts.push('Легендарный сплав ×2');}
  forceAdd('cell',4);forceAdd('crystal',3);parts.push('Ячейки ×4, кристаллы ×3');
  banner('🌀 Аномалия пройдена: '+parts.join(', '));
  spawnParts(pt.x,pt.y,'#b07bff',50,300);SFX.obelisk();
  if(G.event&&G.event.kind==='anomaly')G.event={kind:null,name:'',t:0};
}
function startDefense(){
  const tr=G.transmitter;tr.defending=true;tr.wave=0;tr.waveT=2.5;tr.armed=false;
  G.questStage=7;banner('🚀 «Орион» запущен! Держите оборону: 5 волн! Передатчик: 1000 ХП');
  log('⚠️ Волны мобов идут на передатчик. Если «Орион» разрушат — всё придётся чинить заново!','bad');SFX.alarm();
}
function updateDefense(dt){
  const tr=G.transmitter;if(!tr.defending)return;
  tr.waveT-=dt;
  if(tr.hp<=0){
    tr.defending=false;tr.built=false;tr.hp=1000;tr.wave=0;G.questStage=5;
    spawnParts(tr.x,tr.y,'#ff8c42',70,380);SFX.boom();
    banner('💥 «Орион» разрушен! Придётся чинить передатчик заново…');log('Передатчик уничтожен мобами. Соберите снова: 3 сплава, 5 ячеек, 2 кристалла.','bad');
    return;
  }
  if(tr.waveT<=0){
    if(tr.wave<5){
      tr.wave++;
      const pool=tr.wave>=3?['golem','night','eagle','crab']:['crab','night','eagle'];
      spawnWave(tr.x,tr.y,4+tr.wave*2,pool,'transmitter');
      tr.waveT=42;
      banner('🌊 Волна '+tr.wave+'/5 — мобы атакуют «Орион»!');
    }else{
      const alive=G.mobs.some(m=>m.hp>0&&m.targetMode==='transmitter');
      if(!alive){completeDefense();}
      else tr.waveT=5;
    }
  }
}
function completeDefense(){
  const tr=G.transmitter;tr.defending=false;tr.wave=0;tr.waveT=0;
  G.questStage=8;G.winT=0;
  banner('✅ Оборона выдержана! Сигнал «Ориона» ушёл. Спасательный корабль летит!');
  log('🚀 Земля услышала вас! Спасатели уже в пути. Продержитесь ещё немного…','good');SFX.obelisk();
  G.journal.push({title:'🚀 Сигнал ушёл',text:'Передатчик «Орион» проработал и отправил сигнал спасения. Пять волн выдернуто. Впервые за долгое время на Луне тихо.'});
}

/* ---------- Частицы, столкновения, здания ---------- */
function spawnParts(x,y,color,n,speed){
  if(!G.parts)G.parts=[];
  for(let i=0;i<n;i++){const a=rnd(0,Math.PI*2),s=rnd(speed*0.25,speed);
    G.parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,t:0,life:rnd(0.3,0.9),color,size:rnd(2,5)});}
  if(G.parts.length>700)G.parts.splice(0,G.parts.length-700);
}
function addFloat(x,y,text,color){G.floats.push({x,y,text,color,t:0});if(G.floats.length>60)G.floats.shift();}
function buildingSolid(b){
  const def=BUILD_MAP[b.type];
  if(b.type==='lander')return true;
  if(!def||!def.solid)return false;
  if(def.door&&b.isOpen)return false;
  return true;
}
function damageBuilding(b,dmg){
  if(!b||b.type==='lander')return;
  b.hp-=dmg;G.hermT=0;
  if(b.hp<=0){
    spawnParts(b.x,b.y,'#ff9c42',26,220);
    if(selectedBuilding===b){selectedBuilding=null;$('inspectPanel').classList.add('hidden');}
    G.buildings=G.buildings.filter(x=>x!==b);
    if(dist(b.x,b.y,G.player.x,G.player.y)<500)log('💥 Постройка разрушена: '+(BUILD_MAP[b.type]?BUILD_MAP[b.type].name:b.type),'bad');
    SFX.boom();
  }
}
function resolveCircle(e,isFlying){
  if(isFlying)return null;
  let hit=null;
  for(const b of G.buildings){
    if(!buildingSolid(b))continue;
    const cx=clamp(e.x,b.x-b.w/2,b.x+b.w/2),cy=clamp(e.y,b.y-b.h/2,b.y+b.h/2);
    const dx=e.x-cx,dy=e.y-cy,d2=dx*dx+dy*dy;
    if(d2<e.r*e.r){
      hit=b;
      if(d2>0.01){const d=Math.sqrt(d2);e.x=cx+dx/d*e.r;e.y=cy+dy/d*e.r;}
      else{e.x=b.x-b.w/2-e.r;}
    }
  }
  return hit;
}
function nearHeater(x,y){return G.buildings.some(b=>b.type==='heater'&&b.active&&dist(b.x,b.y,x,y)<280);}
function angleDiff(a,b){let d=a-b;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return Math.abs(d);}
/* ---------- Бой ---------- */
function damageMob(m,dmg,ang,opts){
  opts=opts||{};
  if(!m||m.hp<=0)return;
  if(m.isBoss&&!G.obelisk.green&&!G.bossDefeated){
    if(G.time-(m.shieldMsgT||0)>2){m.shieldMsgT=G.time;addFloat(m.x,m.y-60,'🛡️ ЩИТ: нужен Зелёный обелиск','#57c7ff');}
    spawnParts(m.x,m.y,'#57c7ff',5,180);return;
  }
  m.hp-=dmg;m.flashT=0.12;m.aggro=true;m.lastHitT=G.time;
  if(m.state==='hidden'){m.state='chase';spawnParts(m.x,m.y,'#9a8f7a',14,170);addFloat(m.x,m.y-34,'ЭТО НЕ КАМЕНЬ!','#ff5c5c');}
  const kb=opts.kb||0;
  if(kb&&!m.isBoss&&m.type!=='golem'&&m.type!=='goldgolem'){m.knockX+=Math.cos(ang)*kb;m.knockY+=Math.sin(ang)*kb;}
  if(dmg>0)addFloat(m.x+rnd(-14,14),m.y-10,'-'+Math.round(dmg),opts.color||'#ffd24d');
  spawnParts(m.x,m.y,'#ff5c5c',4,150);
  if(m.hp<=0)killMob(m);
}
function killMob(m){
  if(m.countedDeath)return;m.countedDeath=true;m.hp=0;
  G.stats.kills++;G.questFlags.kills=(G.questFlags.kills||0)+1;G.corpseQueue++;
  const t=MOBTYPES[m.type];
  for(const k in t.drop){const n=t.drop[k];for(let i=0;i<n;i++){
    G.drops.push({x:m.x+rnd(-24,24),y:m.y+rnd(-24,24),id:k,t:0,bob:rnd(0,6),gone:false});
  }}
  spawnParts(m.x,m.y,m.color,m.isBoss?70:22,m.isBoss?380:220);
  if(m.isBoss){
    G.bossDefeated=true;G.boss=null;G.shake=14;
    banner('☠️ Пожиратель кристаллов уничтожен! Сердечник аномалии мёртв');
    log('☠️ Босс повержен. Из сердечника выпали редкий сплав и кристаллы. Теперь кратер и «Орион».','good');
    G.journal.push({title:'☠️ Пожиратель кристаллов',text:'Сердечник аномалии уничтожен. Перед смертью он прошептал что-то про «дрейф» и про то, что Луна — это не мёртвый камень, а нечто спящее. Не время думать. Спасатели уже близко.'});
    SFX.boom();updateQuest();
  }else if(m.type==='goldgolem'){
    toast('🌟 Золотой голем повержен! Легендарный сплав — ваш.','gold');log('Из золотого голема выпал легендарный сплав.','story');
  }
  if(m.spawner){m.spawner.mob=null;m.spawner.timer=rnd(35,65);}
  SFX.hit();
}
function explodeAoE(x,y,r,dmg,ang){
  spawnParts(x,y,'#b07bff',26,340);spawnParts(x,y,'#ffffff',10,200);
  for(const m of [...G.mobs]){if(m.hp>0&&dist(x,y,m.x,m.y)<r+m.r){const a=Math.atan2(m.y-y,m.x-x);damageMob(m,Math.round(dmg*(1-dist(x,y,m.x,m.y)/(r*2.2))),a,{kb:320});}}
  for(const b of [...G.buildings]){if(dist(x,y,b.x,b.y)<r*0.7)damageBuilding(b,35);}
  G.shake=Math.max(G.shake||0,5);
}
function startReloadSilent(){
  const p=G.player,w=WEAPONS[p.weapon];if(!w||w.mag>=900)return;const a=getAmmo(p.weapon);
  if(a.reload<=0&&a.mag<w.mag)a.reload=w.reload;
}
function playerShoot(dt){
  const p=G.player;if(p.dead||p.stunT>0)return;
  if(anyPanelOpen()||buildSel||G.paused)return;
  const w=WEAPONS[p.weapon];if(!w)return;
  p.weaponCd-=dt;
  const ammo=getAmmo(p.weapon);
  if(ammo.reload>0){ammo.reload-=dt;if(ammo.reload<=0)ammo.mag=w.mag;}
  if(!mouse.down)return;
  if(p.weaponCd>0)return;
  const ang=p.angle;
  // особые системы
  if(w.invis){
    if(p.energy<w.ecost){toast('Нет энергии для голопроектора','bad');p.weaponCd=0.4;return;}
    p.energy-=w.ecost;p.invisT=w.invis;p.weaponCd=w.cd;
    spawnParts(p.x,p.y,'#9df',22,170);toast('👻 Невидимость на 5 сек!');SFX.stun();return;
  }
  if(w.stun){
    if(p.energy<w.ecost){toast('Нет энергии для излучателя','bad');p.weaponCd=0.4;return;}
    p.energy-=w.ecost;p.weaponCd=w.cd;p.noise=1;
    for(const m of G.mobs){if(m.hp>0&&dist(p.x,p.y,m.x,m.y)<290){m.stunT=Math.max(m.stunT,w.stun);m.aggro=true;addFloat(m.x,m.y-30,'💫 ОГЛУШЕНИЕ','#9df');}}
    spawnParts(p.x,p.y,'#5cc8ff',30,300);SFX.stun();log('🔊 Акустический импульс! Мобы оглушены на 10 сек.');return;
  }
  if(w.melee){
    if(p.energy<w.ecost){toast('Нет энергии для катаны','bad');p.weaponCd=0.3;return;}
    p.energy-=w.ecost;p.weaponCd=w.cd;
    let hit=false;
    for(const m of [...G.mobs]){if(m.hp<=0)continue;const d=dist(p.x,p.y,m.x,m.y);const a=Math.atan2(m.y-p.y,m.x-p.x);
      if(d<105+m.r&&angleDiff(a,ang)<1.05){damageMob(m,w.dmg,a,{kb:200});hit=true;}}
    // эффект взмаха
    for(let i=0;i<10;i++){const a=ang-1+i*0.22;G.parts.push({x:p.x+Math.cos(a)*60,y:p.y+Math.sin(a)*60,vx:Math.cos(a)*120,vy:Math.sin(a)*120,t:0,life:0.22,color:'#8ef',size:4});}
    if(hit)SFX.melee();else SFX.melee();
    p.noise=Math.max(p.noise,0.25);return;
  }
  // огнестрел
  if(ammo.reload>0)return;
  if(ammo.mag<=0){startReloadSilent();return;}
  if(p.energy<w.ecost){if(G.time-(G.noEnT||0)>1.5){G.noEnT=G.time;toast('🔋 Нет энергии скафандра! Ячейка в рюкзаке или стойте у панели.','bad');}beep(180,120,0.08,'square',0.05);p.weaponCd=0.3;return;}
  p.energy-=w.ecost;ammo.mag--;p.weaponCd=w.cd;p.noise=1;p.muzzleT=0.06;
  const sp=p.weapon==='gravgun'?760:980;
  G.projs.push({x:p.x+Math.cos(ang)*26,y:p.y+Math.sin(ang)*26,vx:Math.cos(ang)*sp+p.vx*0.3,vy:Math.sin(ang)*sp+p.vy*0.3,
    dmg:w.dmg,type:p.weapon,aoe:w.aoe||0,life:p.weapon==='gravgun'?1.5:0.95,t:0});
  spawnParts(p.x+Math.cos(ang)*30,p.y+Math.sin(ang)*30,p.weapon==='gravgun'?'#b07bff':'#ffd24d',3,120);
  if(p.weapon==='gravgun')SFX.grav();else SFX.shoot();
  if(ammo.mag<=0)startReloadSilent();
}
function updateProjectiles(dt){
  for(const pr of G.projs){
    pr.t+=dt;pr.x+=pr.vx*dt;pr.y+=pr.vy*dt;
    if(Math.random()<0.6)G.parts.push({x:pr.x,y:pr.y,vx:0,vy:0,t:0,life:0.18,color:pr.type==='gravgun'?'#b07bff':'#ffe27a',size:pr.type==='gravgun'?5:2});
    let dead=pr.t>=pr.life||pr.x<10||pr.y<10||pr.x>WORLD.w-10||pr.y>WORLD.h-10;
    if(!dead){
      const ba=buildingAt(pr.x,pr.y);
      if(ba&&buildingSolid(ba)&&ba.built>=1){dead=true;}
    }
    if(!dead){
      for(const m of G.mobs){
        if(m.hp<=0)continue;
        if(dist(pr.x,pr.y,m.x,m.y)<m.r+5){
          const a=Math.atan2(pr.vy,pr.vx);
          if(pr.aoe)explodeAoE(pr.x,pr.y,pr.aoe,pr.dmg,a);
          else damageMob(m,pr.dmg,a,{kb:pr.type==='revolver'?160:70});
          dead=true;break;
        }
      }
    }
    pr.gone=dead;
    if(dead&&pr.aoe&&pr.t>=pr.life)explodeAoE(pr.x,pr.y,pr.aoe,pr.dmg,Math.atan2(pr.vy,pr.vx));
  }
  G.projs=G.projs.filter(p=>!p.gone);
}
/* ---------- Мобы: ИИ ---------- */
function mobPerception(m){
  const base={crab:185,golem:280,eagle:380,shark:340,night:430,goldgolem:320,boss:520}[m.type]||250;
  const p=G.player;let v=base;
  if(p.invisT>0)v*=0.22;
  else if(p.noise>0.6)v*=1.5;
  if(p.sneak)v*=0.6;
  return v;
}
function steerMob(m,tx,ty,speed,dt,damp){
  const dx=tx-m.x,dy=ty-m.y,d=Math.hypot(dx,dy)||1;
  const k=1-Math.exp(-(damp||4)*dt);
  m.vx+=(dx/d*speed-m.vx)*k;m.vy+=(dy/d*speed-m.vy)*k;
  m.x+=m.vx*dt;m.y+=m.vy*dt;
}
function updateMobs(dt){
  const p=G.player,nf=nightFactor();
  const nightBuffSpeed=m=>m.type==='golem'||m.type==='goldgolem'||m.type==='boss'?(nf>0.5?1.3:1):1;
  const nightBuffDmg=m=>(m.type==='golem'||m.type==='goldgolem'||m.type==='boss')&&nf>0.5?1.5:1;
  for(const m of G.mobs){
    if(m.hp<=0||m.gone)continue;
    m.anim+=dt;if(m.flashT>0)m.flashT-=dt;
    if(m.stunT>0){m.stunT-=dt;m.x+=m.knockX*dt;m.y+=m.knockY*dt;m.knockX*=0.88;m.knockY*=0.88;continue;}
    m.x+=m.knockX*dt;m.y+=m.knockY*dt;m.knockX*=Math.exp(-6*dt);m.knockY*=Math.exp(-6*dt);
    if(m.atkT>0)m.atkT-=dt;
    if(m.buildAtkT>0)m.buildAtkT-=dt;
    const dP=dist(m.x,m.y,p.x,p.y);
    const perc=mobPerception(m);
    if(m.aggro&&!m.isBoss&&dP>perc*2.6&&G.time-(m.lastHitT||0)>9){m.aggro=false;m.targetMode='player';}
    // определение цели
    let tx=p.x,ty=p.y,targetKind='player';
    const tr=G.transmitter;
    if(m.targetMode==='transmitter'&&tr.defending){tx=tr.x;ty=tr.y;targetKind='transmitter';}
    else if(m.noiseInvestT>0&&m.targetMode==='point'){m.noiseInvestT-=dt;tx=m.pointX;ty=m.pointY;targetKind='point';if(m.noiseInvestT<=0)m.targetMode='player';}
    // шум игрока / приманка
    if(G.noisePoint&&m.targetMode!=='transmitter'){
      const dn=dist(m.x,m.y,G.noisePoint.x,G.noisePoint.y);
      if(dn<620){tx=G.noisePoint.x;ty=G.noisePoint.y;targetKind='point';}
    }
    if(G.tempNoises)for(const nz of G.tempNoises){if(dist(m.x,m.y,nz.x,nz.y)<nz.r&&m.targetMode!=='transmitter'){tx=nz.x;ty=nz.y;targetKind='point';}}
    const seesPlayer=(dP<perc&&p.invisT<=0)||m.aggro;
    if(seesPlayer&&m.targetMode!=='transmitter'){tx=p.x;ty=p.y;targetKind='player';}
    const ox=m.x,oy=m.y;
    let moving=false;
    const spd=m.speed*nightBuffSpeed(m);
    if(m.type==='crab'&&m.state==='hidden'){
      if(dP<185&&p.z<42){m.state='chase';m.aggro=true;spawnParts(m.x,m.y,'#9a8f7a',14,170);addFloat(m.x,m.y-36,'ЭТО НЕ КАМЕНЬ!','#ff5c5c');log('🦀 Каменный краб притворялся камнем!','bad');}
    }else if(m.type==='eagle'){
      // орбита + пикирование
      const ctrHere=(dP<perc||m.aggro)&&targetKind==='player';
      const ccx=ctrHere?tx:m.homeX,ccy=ctrHere?ty:m.homeY;
      const a=Math.atan2(ccy-m.y,ccx-m.x)+Math.PI/2*Math.sin(m.anim*1.7);
      const wantX=ccx+Math.cos(a)*130,wantY=ccy+Math.sin(a)*130;
      if(dP<340&&ctrHere)steerMob(m,p.x,p.y,spd*1.35,dt,3);
      else steerMob(m,wantX,wantY,spd,dt,2.5);
      moving=true;
    }else if(m.type==='shark'){
      const myWater=inWater(m.x,m.y);
      if(myWater){
        if(seesPlayer||targetKind!=='player')steerMob(m,tx,ty,spd,dt,4);
        else{const a=m.anim*0.5;steerMob(m,m.homeX+Math.cos(a)*90,m.homeY+Math.sin(a)*70,spd*0.4,dt,2);}
      }else{
        // выпрыгнула на берег за игроком
        if(dP<280)steerMob(m,p.x,p.y,spd*1.15,dt,5);
        else steerMob(m,3320,2020,spd,dt,3); // обратно в море
      }
      moving=true;
    }else if(m.isBoss){
      if(m.dormant&&dP>520&&!m.aggro){m.vx*=0.9;m.vy*=0.9;}
      else{
        m.dormant=false;m.aggro=true;
        if(m.slamPhase===1){m.vx*=0.8;m.vy*=0.8;}
        else{steerMob(m,tx,ty,spd*(m.hp<m.maxHp*0.5?1.25:1),dt,2.5);moving=true;}
      }
    }else{
      // наземные: краб, голем, ночная тварь, золотой голем
      const active=seesPlayer||targetKind!=='player'||m.aggro;
      if(active){steerMob(m,tx,ty,spd,dt,m.type==='night'?5:3.2);moving=true;}
      else{
        // патруль у дома
        m.wanderT-=dt;
        if(dist(m.x,m.y,m.homeX,m.homeY)>420)steerMob(m,m.homeX,m.homeY,spd*0.5,dt,3);
        else if(m.wanderT<=0){m.wanderT=rnd(2,5);m.wx=m.homeX+rnd(-150,150);m.wy=m.homeY+rnd(-150,150);}
        if(m.wx!==undefined)steerMob(m,m.wx,m.wy,spd*0.35,dt,2);
      }
    }
    // наземные не заходят в глубокую воду
    if(!moving)m.vx*=0.9,m.vy*=0.9;
    else if(['crab','golem','goldgolem','night'].includes(m.type)&&inWater(m.x,m.y)&&!inWater(ox,oy)){
      if(!inWater(m.x,oy))m.x=ox;else if(!inWater(ox,m.y))m.y=oy;else{m.x=ox;m.y=oy;}
    }
    m.x=clamp(m.x,30,WORLD.w-30);m.y=clamp(m.y,30,WORLD.h-30);
    // столкновения со зданиями (летающие игнорируют)
    const flew=m.type==='eagle';
    const hitB=resolveCircle(m,flew);
    if(hitB&&(m.type==='golem'||m.type==='goldgolem'||m.isBoss)&&m.buildAtkT<=0){
      m.buildAtkT=1.3;damageBuilding(hitB,Math.round(m.suit*0.55));spawnParts(hitB.x,hitB.y,'#aaa',8,150);
    }
    // удары босса: телеграфный слэм
    if(m.isBoss&&!m.dormant){
      if(m.hp<m.maxHp*0.66&&!m.sum66){m.sum66=true;spawnWave(m.x,m.y,3,['night','crab'],'player');banner('☠️ Пожиратель кристаллов зовёт рой!');}
      if(m.hp<m.maxHp*0.33&&!m.sum33){m.sum33=true;spawnWave(m.x,m.y,4,['night','golem'],'player');banner('☠️ Финальная фаза Пожирателя!');}
      if(m.slamPhase===0){
        m.slamT-=dt;
        if(m.slamT<=0&&dP<520){m.slamPhase=1;m.slamTimer=1.0;m.slamX=p.x+p.vx*0.35;m.slamY=p.y+p.vy*0.35;addFloat(m.x,m.y-70,'СЛЭМ!','#ff5c5c');SFX.grav();}
      }else{
        m.slamTimer-=dt;
        if(m.slamTimer<=0){
          m.slamPhase=0;m.slamT=m.hp<m.maxHp*0.5?4:6.5;G.shake=11;
          spawnParts(m.slamX,m.slamY,'#57c7ff',42,360);SFX.boom();
          if(dist(p.x,p.y,m.slamX,m.slamY)<145&&p.z<35)damagePlayer(120,180,'Пожиратель кристаллов');
          for(const b of [...G.buildings])if(dist(b.x,b.y,m.slamX,m.slamY)<160)damageBuilding(b,150);
        }
      }
    }
    // атака цели
    if(m.atkT<=0){
      if(targetKind==='transmitter'&&tr.defending){
        if(dist(m.x,m.y,tr.x,tr.y)<m.r+60){
          tr.hp-=Math.max(8,Math.round(m.suit*0.8));m.atkT=1.4;
          spawnParts(tr.x,tr.y-20,'#ff9c42',10,180);
          if(G.time-(G.transHitMsgT||0)>3){G.transHitMsgT=G.time;log('⚠️ Передатчик «Орион» под ударом! ХП: '+Math.ceil(tr.hp),'bad');}
        }
      }else if(targetKind==='player'&&seesPlayer){
        const range=m.r+p.r+(m.type==='eagle'?30:10);
        if(dP<range){
          const dodgedJump=p.z>34&&m.type!=='eagle';
          m.atkT=m.isBoss?1.8:(m.type==='golem'||m.type==='goldgolem'?1.6:1.05);
          if(dodgedJump){addFloat(p.x,p.y-40,'Прыжок! 💨','#8ef');}
          else{
            damagePlayer(Math.round(m.suit*nightBuffDmg(m)),Math.round(m.dmg*nightBuffDmg(m)),MOBTYPES[m.type].name);
            const a=Math.atan2(p.y-m.y,p.x-m.x);p.vx+=Math.cos(a)*170;p.vy+=Math.sin(a)*170;
          }
          if(m.type==='shark'){spawnParts(p.x,p.y,'#7dd4ff',16,200);}
        }
      }
    }
    // деспавн далёких
    if(!m.isBoss&&m.spawner){
      if(dist(m.x,m.y,p.x,p.y)>1300){m.gone=true;m.spawner.mob=null;m.spawner.timer=15;}
    }else if(!m.isBoss&&m.targetMode!=='transmitter'&&dist(m.x,m.y,p.x,p.y)>1550){m.gone=true;}
    if(m.type==='night'&&nf<0.3&&m.targetMode!=='transmitter'){m.gone=true;spawnParts(m.x,m.y,'#7b5cff',10,150);}
  }
  // разделение мобов
  const alive=G.mobs.filter(m=>m.hp>0&&!m.gone);
  for(let i=0;i<alive.length;i++)for(let j=i+1;j<alive.length;j++){
    const a=alive[i],b=alive[j];const dx=b.x-a.x,dy=b.y-a.y;const d=Math.hypot(dx,dy);const min=a.r+b.r;
    if(d>0.01&&d<min){const push=(min-d)/2/d;a.x-=dx*push;a.y-=dy*push;b.x+=dx*push;b.y+=dy*push;}
  }
  G.mobs=G.mobs.filter(m=>m.hp>0&&!m.gone);
  // спавнеры
  for(const sp of G.spawners){
    if(sp.mob&&sp.mob.hp<=0){sp.mob=null;sp.timer=rnd(35,65);}
    if(!sp.mob){
      sp.timer-=dt;
      if(sp.timer<=0&&dist(sp.x,sp.y,p.x,p.y)>640){
        const m=spawnMob(G,sp.type,sp.x,sp.y);m.spawner=sp;sp.mob=m;G.mobs.push(m);sp.timer=rnd(35,65);
      }
    }
  }
}

/* ---------- Игрок: движение, выживание, радиация ---------- */
function tickHp(amount,cause){
  const p=G.player;if(p.dead)return;
  p.hp=clamp(p.hp-amount,0,p.maxHp);
  if(p.hp<=0)die(cause);
}
function updatePlayer(dtW,dtS){
  const p=G.player;if(p.dead)return;
  // таймеры
  if(p.invisT>0)p.invisT-=dtW;
  if(p.sealT>0)p.sealT-=dtS;
  if(p.stunT>0)p.stunT-=dtW;
  if(p.muzzleT>0)p.muzzleT-=dtW;
  if(p.healOverTime){p.hp=clamp(p.hp+p.healOverTime.rate*dtS,0,p.maxHp);p.healOverTime.t-=dtS;if(p.healOverTime.t<=0)p.healOverTime=null;}
  const ix=((keys.KeyD||keys.ArrowRight)?1:0)-((keys.KeyA||keys.ArrowLeft)?1:0);
  const iy=((keys.KeyS||keys.ArrowDown)?1:0)-((keys.KeyW||keys.ArrowUp)?1:0);
  const ilen=Math.hypot(ix,iy);
  p.moving=ilen>0&&p.stunT<=0;
  p.sprinting=p.moving&&(keys.ShiftLeft||keys.ShiftRight)&&!p.sneak;
  let speed=215;
  if(p.sprinting)speed*=1.5;
  if(p.sneak)speed*=0.5;
  if(G.herm.inside)speed*=1.2;
  if(p.equipped.cart)speed*=0.8;
  const tier=suitTier(p.suit);
  if(tier===1)speed*=0.95;else if(tier===2)speed*=0.8;else if(tier===3)speed*=0.7;
  if(p.energy<=0)speed*=0.7;
  const swimming=inWater(p.x,p.y);
  const deep=Math.pow((p.x-3320)/(920*0.55),2)+Math.pow((p.y-2020)/(660*0.55),2)<1;
  p.underwater=deep;
  if(swimming)speed*=deep?0.42:0.58;
  const zone=zoneOf(p.x,p.y).id;
  p.cold=false;
  if(zone==='ice'&&!G.herm.inside&&!nearHeater(p.x,p.y)){speed*=0.9;p.cold=true;}
  const wt=totalWeight();
  if(wt>180)speed*=0.55;else if(wt>120)speed*=0.75;
  // лестницы ускоряют
  const onStairs=G.buildings.some(b=>b.type==='stairs'&&Math.abs(p.x-b.x)<=b.w/2&&Math.abs(p.y-b.y)<=b.h/2);
  if(onStairs)speed*=1.15;
  const tvx=ilen>0&&p.stunT<=0?ix/ilen*speed:0;
  const tvy=ilen>0&&p.stunT<=0?iy/ilen*speed:0;
  const acc=1-Math.exp(-11*dtW);
  p.vx+=(tvx-p.vx)*acc;p.vy+=(tvy-p.vy)*acc;
  p.x+=p.vx*dtW;p.y+=p.vy*dtW;
  resolveCircle(p,false);
  p.x=clamp(p.x,25,WORLD.w-25);p.y=clamp(p.y,25,WORLD.h-25);
  // лунная гравитация: прыжки в 1.5 раза выше, падение медленнее
  if(jumpQueued){jumpQueued=false;
    if(p.z<=0&&p.stunT<=0){p.vz=450;p.z=1;SFX.jump();spawnParts(p.x,p.y+8,'#cfd8e8',5,80);}
  }
  if(p.z>0||p.vz!==0){
    const fallSpeed=-p.vz;
    p.vz-=640*dtW;p.z+=p.vz*dtW;
    if(p.z<=0){p.z=0;p.vz=0;if(fallSpeed>280){p.noise=Math.max(p.noise,0.85);spawnParts(p.x,p.y+10,'#cfd8e8',12,150);}}
  }
  p.angle=Math.atan2(mouse.wy-p.y,mouse.wx-p.x);
  // шум для мобов
  const noiseTarget=p.stunT>0?1:(!p.moving?0.07:p.sneak?0.15:p.sprinting?0.85:0.45);
  p.noise+=(noiseTarget-p.noise)*(1-Math.exp(-3*dtW));
  if(p.noise<noiseTarget)p.noise=noiseTarget;
  /* --- расходные параметры (simDt: ускорение времени влияет) --- */
  const drainMul=p.sprinting?1.5:p.sneak?0.2:p.moving?0.8:0.5;
  p.food=clamp(p.food-0.5*drainMul*dtS*(p.sprinting?2:1),0,p.maxFood);
  p.water=clamp(p.water-0.5*drainMul*dtS*(p.sprinting?2:1),0,p.maxWater);
  if(p.food<=0)tickHp(1*dtS,'голод');
  if(p.water<=0)tickHp(1*dtS,'обезвоживание');
  // кислород
  if(G.herm.inside&&G.herm.hasO2){
    let refill=G.herm.hasFilter?45:18;
    const o2count=G.buildings.filter(b=>b.type==='o2gen'&&b.active).length||1;
    if(G.herm.cells*12>o2count*100)refill*=0.5;
    p.o2=clamp(p.o2+refill*dtS,0,p.maxO2);
    if(G.herm.hasFilter)p.co2=clamp(p.co2-3*dtS,0,100);
    else{p.co2=clamp(p.co2+0.3*dtS,0,100);if(p.co2>55)tickHp(2*dtS,'удушье CO₂ в гермозоне');}
  }else if(G.buildings.some(b=>(b.type==='lander'||(b.type==='o2gen'&&b.active))&&dist(b.x,b.y,p.x,p.y)<(b.type==='lander'?300:340))){
    p.o2=clamp(p.o2+35*dtS,0,p.maxO2);p.co2=clamp(p.co2-1*dtS,0,100);
  }else{
    p.co2=clamp(p.co2-1*dtS,0,100);
    let o2drain=(p.sprinting?1.5:p.sneak?0.7:1)*(tier===1?2:tier===2?3:1);
    if(p.underwater)o2drain*=1.8;
    p.o2=clamp(p.o2-o2drain*dtS,0,p.maxO2);
    if(p.o2<=0){tickHp(6*dtS,'кислородное голодание');if(G.time-(G.o2WarnT||0)>6){G.o2WarnT=G.time;log('🫧 Кислород на нуле! Гермозона с генератором O₂ или ремонт скафандра.','bad');}}
  }
  // радиация
  let radRate=0;
  if(inCrater(p.x,p.y))radRate=10;
  else{for(const n of G.nodes){if(n.type==='radsand'&&n.amt>0&&dist(p.x,p.y,n.x,n.y)<78){radRate=8;break;}}}
  if(radRate>0){
    if(p.cloakOn)radRate*=0.1;
    if(p.exo)radRate*=0.5;
    radDamage(radRate,dtW);
    if(G.time-(G.radWarnT||0)>5){G.radWarnT=G.time;log('☢️ Радиация: '+(p.cloakOn?'накидка держит −90% ('+radRate.toFixed(1)+' ХП/сек)':'−10 ХП/сек! Скрафтите свинцовую накидку'),'bad');}
  }else p.rad=clamp(p.rad-3*dtW,0,100);
  // разгерметизация
  if(p.suit<=0){
    if(p.airHurtT<=0)p.airHurtT=5;
    p.airHurtT-=dtW;
    tickHp(50*dtW,'разгерметизация скафандра');
    p.decompT=(p.decompT||0)-dtW;
    if(p.decompT<=0){p.decompT=4;p.stunT=Math.max(p.stunT,1.6);addFloat(p.x,p.y-44,'ОГЛУШЕНИЕ','#ff5c5c');}
    if(p.airHurtT<=0&&!p.dead)die('разгерметизация (нано-паста не использована за 5 сек)');
  }else{p.airHurtT=0;p.decompT=0;}
  // регенерация
  const idleCombat=G.time-p.lastCombatT>8;
  if(idleCombat&&!p.dead){
    let regen=0.12;
    if(G.herm.inside&&G.herm.hasO2&&G.herm.hasFilter)regen=2;
    else if(G.buildings.some(b=>(b.type==='lander'||b.type==='bed')&&dist(b.x,b.y,p.x,p.y)<280))regen=0.5;
    p.hp=clamp(p.hp+regen*dtS,0,p.maxHp);
  }
  if(p.suit>0&&G.time-p.lastCombatT>5)p.suit=clamp(p.suit+(tier===2?0.6:1)*dtS,0,p.maxSuit);
  // энергия скафандра
  let enRegen=0;
  if(p.moving)enRegen+=5;
  if(G.herm.hasO2&&G.herm.inside)enRegen+=10;
  const nearSolar=G.buildings.some(b=>(b.type==='solar'||b.type==='solar2')&&b.active&&dist(b.x,b.y,p.x,p.y)<850);
  if(nearSolar)enRegen+=50*sunFactor();
  if(G.buildings.some(b=>(b.type==='battS'||b.type==='battM'||b.type==='battL')&&dist(b.x,b.y,p.x,p.y)<450))enRegen+=20;
  if(!p.sprinting)enRegen+=p.moving?0:1;
  p.energy=clamp(p.energy+enRegen*dtS,0,p.maxEnergy);
  if(p.equipped.detector&&hasItem('detector'))p.energy=clamp(p.energy-10*dtS,0,p.maxEnergy);
  if(p.cold&&G.time-(G.coldWarnT||0)>9){G.coldWarnT=G.time;log('🥶 −40°C в ледяных пещерах: замедление. Обогреватель или гермозона помогут.','bad');}
  if(placingHeld&&buildSel){
    const pl=placementAt(mouse.wx,mouse.wy);
    if(pl){const k=pl.x+','+pl.y;if(k!==G.lastPlaceKey){G.lastPlaceKey=k;tryPlaceAtMouse();}}
  }
}
/* ---------- Дроп, каналы действий, события ---------- */
function updateDrops(dt){
  const p=G.player;
  for(const d of G.drops){
    if(d.gone)continue;
    d.t+=dt;d.bob+=dt*3;
    if(d.t>35){d.gone=true;continue;}
    let tx=null,ty=null,range=0;
    if(G.drone&&p.equipped.drone){tx=G.drone.x;ty=G.drone.y;range=175;}
    else{tx=p.x;ty=p.y;range=115;}
    const dd=dist(d.x,d.y,tx,ty);
    if(dd<range&&dd>1){const sp=290;d.x+=(tx-d.x)/dd*sp*dt;d.y+=(ty-d.y)/dd*sp*dt;}
    if(dd<42){
      if(addItem(d.id,1,true)){d.gone=true;SFX.pickup();if(RES[d.id]&&Math.random()<0.18)addFloat(p.x,p.y-30,'+'+RES[d.id].name,'#8ef');}
    }
  }
  G.drops=G.drops.filter(d=>!d.gone);
  if(G.drone){
    const dr=G.drone;dr.t+=dt;
    const tx=p.x+Math.cos(dr.t*0.8)*52,ty=p.y-52+Math.sin(dr.t*1.7)*10;
    dr.x+=(tx-dr.x)*(1-Math.exp(-4*dt));dr.y+=(ty-dr.y)*(1-Math.exp(-4*dt));
  }
}
function completeHarvest(n){
  if(n.amt<=0)return;
  if(!addItem(n.type,1,true)){
    toast('🎒 Рюкзак полон — добыча невозможна','bad');return;
  }
  G.stats.harvested++;
  n.amt--;if(n.amt<=0)n.nextAt=G.simTime+180;
  spawnParts(n.x,n.y,'#8ef',8,140);SFX.pickup();
  G.player.noise=Math.max(G.player.noise,0.3);
}
function updateChannels(dtW){
  G.currentInteract=G.player.dead?null:getInteract();
  const p=G.player,ch=G.channel;
  if(ch){
    if(ch.kind==='harvest'){
      if(!keys.KeyE||dist(p.x,p.y,ch.node.x,ch.node.y)>135){G.channel=null;}
      else{ch.t+=dtW;if(ch.t>=ch.total){completeHarvest(ch.node);G.channel=null;}}
    }else if(ch.kind==='repair'){
      if(!ch.b||dist(p.x,p.y,ch.b.x,ch.b.y)>200){G.channel=null;toast('Ремонт прерван: вы отошли от станции');}
      else{ch.t+=dtW;if(ch.t>=ch.total){
        if(G.baseE.stored>=100){G.baseE.stored-=100;p.suit=p.maxSuit;p.airHurtT=0;toast('🩹 Скафандр отремонтирован до 100% (−100 эл сети)');SFX.craft();spawnParts(p.x,p.y,'#8ef',24,180);}
        else toast('В сети не хватило 100 эл на ремонт','bad');
        G.channel=null;
      }}
    }else if(ch.kind==='obelisk'){
      const o=obeliskPos(ch.key);
      if(dist(p.x,p.y,o.x,o.y)>165){G.channel=null;toast('Активация прервана: вы покинули зону обелиска');}
      else{
        ch.t+=dtW;
        spawnParts(o.x,o.y,'#ffffff',2,130);
        if(ch.t>ch.total/2&&!ch.spawnedHalf){ch.spawnedHalf=true;spawnWave(o.x,o.y,2,null,'player');}
        if(ch.t>=ch.total){G.channel=null;if(p.energy>=50)completeObelisk(ch.key);else toast('Не хватило 50 эл энергии скафандра','bad');}
      }
    }
    return;
  }
  const it=G.currentInteract;
  if(keys.KeyE&&it&&it.kind==='node'){
    const n=it.data;
    G.channel={kind:'harvest',node:n,t:0,total:(hasItem('multitool')?0.5:1.1)*(n.type==='thermal'||n.type==='radsand'?1.4:1),label:'Добыча: '+RES[n.type].name};
  }
}
function updateEvents(dtW,dtS){
  // цикл дня
  const dayLen=(G.day===1&&!G.endless)?DAY_SECONDS*2.2:DAY_SECONDS; // первый день — длиннее для обучения
  G.cycleT+=dtS/dayLen;
  if(G.cycleT>=1){G.cycleT-=1;startNewDay();}
  const night=isNight();
  if(night&&!G.wasNight)log('🌙 Наступила ночь: видимость −70%, големы +30% скорости и +50% урона, рои тварей ищут вас…','bad');
  if(!night&&G.wasNight)log('☀️ Рассвет. Ночные твари рассеялись.','good');
  G.wasNight=night;
  if(night){
    G.nightT=(G.nightT||5)-dtW;
    if(G.nightT<=0){
      G.nightT=15;
      const cap=Math.min(10,3+G.day);
      const alive=G.mobs.filter(m=>m.type==='night').length;
      if(alive<cap)spawnWave(G.player.x,G.player.y,Math.min(3,cap-alive),['night'],'player');
    }
  }
  // портал
  if(G.portal){G.portal.t-=dtS;if(G.portal.t<=0){G.portal=null;log('🌀 Аномалия закрылась.');}}
  // метеориты
  if(G.event&&G.event.kind==='meteor'){
    G.meteorT-=dtS;
    if(G.meteorT<=0){
      G.meteorT=rnd(4,9);
      const p=G.player;
      const cx=Math.random()<0.5?p.x:(G.buildings[0]?G.buildings[0].x:p.x);
      const cy=Math.random()<0.5?p.y:(G.buildings[0]?G.buildings[0].y:p.y);
      const tx=clamp(cx+rnd(-520,520),80,WORLD.w-80),ty=clamp(cy+rnd(-420,420),80,WORLD.h-80);
      if(!G.meteors)G.meteors=[];
      G.meteors.push({sx:tx+rnd(-240,240),sy:ty-520,tx,ty,t:0,dur:1.15});
    }
  }
  if(G.meteors){
    for(const mt of G.meteors){
      mt.t+=dtW/mt.dur;
      if(mt.t>=1&&!mt.done){
        mt.done=true;G.shake=Math.max(G.shake||0,8);
        const x=mt.tx,y=mt.ty;
        spawnParts(x,y,'#ff9c42',42,360);SFX.boom();
        if(dist(x,y,G.player.x,G.player.y)<300)log('☄️ Метеорит упал рядом!','bad');
        if(dist(x,y,G.player.x,G.player.y)<95&&G.player.z<42)damagePlayer(45,90,'метеорит');
        for(const b of [...G.buildings])if(dist(b.x,b.y,x,y)<125)damageBuilding(b,130);
        const rare=['alloy','crystal','thermal','cell'][Math.floor(rnd(0,4))];
        G.nodes.push({id:8000+Math.floor(rnd(0,1e6)),type:rare,x,y,amt:2,max:2,nextAt:0,seed:rnd(0,10),temp:true,expiresAt:G.simTime+DAY_SECONDS});
        for(const m of [...G.mobs])if(m.hp>0&&dist(x,y,m.x,m.y)<120)damageMob(m,300,0,{kb:260});
      }
    }
    G.meteors=G.meteors.filter(m=>!m.done);
  }
  // победа: спасательный корабль
  if(G.questStage===8&&!G.endless){
    G.winT+=dtW;
    if(G.winT>26&&!G.winShown){
      G.winShown=true;G.paused=true;
      $('winStats').innerHTML=statsHTML();
      $('winScreen').classList.remove('hidden');SFX.obelisk();
    }
  }
}
function updateFx(dt){
  for(const pt of G.parts){pt.t+=dt;pt.x+=pt.vx*dt;pt.y+=pt.vy*dt;pt.vx*=0.92;pt.vy*=0.92;}
  G.parts=G.parts.filter(p=>p.t<p.life);
  for(const f of G.floats){f.t+=dt;f.y-=34*dt;}
  G.floats=G.floats.filter(f=>f.t<1.4);
  if(G.shake>0)G.shake=Math.max(0,G.shake-40*dt);
}
function updateNodes(dtS){
  for(const n of G.nodes){
    if(n.amt<n.max&&G.simTime>=n.nextAt){n.amt=Math.min(n.max,n.amt+1);n.nextAt=G.simTime+150;}
    if(n.temp&&G.simTime>n.expiresAt)n.amt=0;
  }
  G.nodes=G.nodes.filter(n=>!(n.temp&&G.simTime>n.expiresAt+5));
}

/* ---------- Рендер мира ---------- */
function hash2(x,y){let h=Math.sin(x*127.1+y*311.7)*43758.5453;return h-Math.floor(h);}
function ell(x,y,rx,ry){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);}
function w2sx(x){return x-cam.x+VW/2;}function w2sy(y){return y-cam.y+VH/2;}
function drawGround(){
  const L=cam.x-VW/2,R=cam.x+VW/2,T=cam.y-VH/2,B=cam.y+VH/2;
  ctx.fillStyle='#7e828b';ctx.fillRect(0,0,VW,VH);
  // кратеры и пятна реголита по сетке
  const cell=190;
  for(let gx=Math.floor(L/cell);gx<Math.ceil(R/cell);gx++)for(let gy=Math.floor(T/cell);gy<Math.ceil(B/cell);gy++){
    const h=hash2(gx,gy);if(h<0.42){
      const x=gx*cell+h*cell,y=gy*cell+hash2(gy,gx)*cell;
      ctx.fillStyle='rgba(60,63,72,0.35)';ell(w2sx(x),w2sy(y),30+h*55,18+h*32);ctx.fill();
      ctx.fillStyle='rgba(180,185,195,0.30)';ell(w2sx(x)-6,w2sy(y)-5,22+h*40,12+h*22);ctx.fill();
    }
  }
  // зоны
  const zoneDraw=(z,alpha)=>{ctx.globalAlpha=alpha;ctx.fillStyle=z.color;ell(w2sx(z.cx),w2sy(z.cy),z.rx,z.ry);ctx.fill();ctx.globalAlpha=1;};
  zoneDraw(ZONES.find(z=>z.id==='forest'),0.92);
  zoneDraw(ZONES.find(z=>z.id==='ice'),0.85);
  zoneDraw(ZONES.find(z=>z.id==='sea'),1);
  zoneDraw(ZONES.find(z=>z.id==='crater'),0.9);
  // море: волны и мелководье
  const sea=ZONES[2];
  ctx.save();ell(w2sx(sea.cx),w2sy(sea.cy),sea.rx*0.86,sea.ry*0.84);ctx.clip();
  const grd=ctx.createRadialGradient(w2sx(sea.cx),w2sy(sea.cy),80,w2sx(sea.cx),w2sy(sea.cy),900);
  grd.addColorStop(0,'#1a6ea8');grd.addColorStop(0.65,'#12456e');grd.addColorStop(1,'#2b7fb8');
  ctx.fillStyle=grd;ctx.fillRect(0,0,VW,VH);
  ctx.strokeStyle='rgba(180,230,255,0.35)';ctx.lineWidth=2;
  const t0=G?G.time:0;
  for(let i=0;i<Math.min(28,Math.max(4,VW/60));i++){
    const gx=Math.floor(L/150)+i%6,gy=Math.floor(T/120)+Math.floor(i/6);
    const x=w2sx(gx*150+hash2(gx,gy)*120),y=w2sy(gy*120+hash2(gy,gx)*90)+Math.sin(t0*1.3+i)*2;
    ctx.beginPath();ctx.arc(x,y,14+hash2(i,gy)*16,Math.PI*1.1,Math.PI*1.9);ctx.stroke();
  }
  ctx.restore();
  // лёд: трещины
  const ice=ZONES[1];ctx.save();ell(w2sx(ice.cx),w2sy(ice.cy),ice.rx,ice.ry);ctx.clip();
  ctx.strokeStyle='rgba(255,255,255,0.5)';ctx.lineWidth=1.5;
  for(let i=0;i<14;i++){const x=w2sx(ice.cx-500+hash2(i,3)*1000),y=w2sy(ice.cy-400+hash2(3,i)*800);
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+60-hash2(i,7)*120,y+40-hash2(7,i)*80);ctx.lineTo(x+110-hash2(i,9)*160,y+30-hash2(9,i)*60);ctx.stroke();}
  ctx.restore();
  // кратер: свечение
  const cr=ZONES[0];const cg=ctx.createRadialGradient(w2sx(cr.cx),w2sy(cr.cy),40,w2sx(cr.cx),w2sy(cr.cy),520);
  cg.addColorStop(0,'rgba(140,255,90,0.30)');cg.addColorStop(1,'rgba(140,255,90,0)');
  ctx.fillStyle=cg;ctx.beginPath();ctx.arc(w2sx(cr.cx),w2sy(cr.cy),520,0,Math.PI*2);ctx.fill();
}
function drawDecor(){
  if(!G.decor)return;
  const L=cam.x-VW/2-90,R=cam.x+VW/2+90,T=cam.y-VH/2-90,B=cam.y+VH/2+90;
  const nf=G?nightFactor():0;
  for(const d of G.decor){
    if(d.x<L||d.x>R||d.y<T||d.y>B)continue;
    const x=w2sx(d.x),y=w2sy(d.y);ctx.save();ctx.translate(x,y);ctx.rotate(d.rot);ctx.scale(d.s,d.s);
    if(d.kind==='tree'){
      ctx.fillStyle='#3a2d20';ctx.fillRect(-4,-2,8,18);
      const glow=nf>0.2;
      ctx.fillStyle=glow?'#2e8fb8':'#2b6a7a';
      ctx.beginPath();ctx.moveTo(0,-46);ctx.lineTo(17,2);ctx.lineTo(-17,2);ctx.closePath();ctx.fill();
      ctx.fillStyle=glow?'#57c7ff':'#3f93a8';
      ctx.beginPath();ctx.moveTo(0,-52);ctx.lineTo(10,-8);ctx.lineTo(-10,-8);ctx.closePath();ctx.fill();
      ctx.strokeStyle=glow?'rgba(87,199,255,0.7)':'rgba(87,199,255,0.35)';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(0,-46);ctx.lineTo(0,-6);ctx.stroke();
      if(glow){const g=ctx.createRadialGradient(0,-24,2,0,-24,52);g.addColorStop(0,'rgba(87,199,255,0.20)');g.addColorStop(1,'rgba(87,199,255,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,-24,52,0,Math.PI*2);ctx.fill();}
    }else if(d.kind==='shard'){
      ctx.fillStyle='#cfeaf8';ctx.beginPath();ctx.moveTo(0,-30);ctx.lineTo(12,8);ctx.lineTo(-12,8);ctx.closePath();ctx.fill();
      ctx.fillStyle='#9fd0e8';ctx.beginPath();ctx.moveTo(8,-18);ctx.lineTo(18,8);ctx.lineTo(2,8);ctx.closePath();ctx.fill();
    }else if(d.kind==='island'){
      ctx.fillStyle='#c9b183';ell(0,0,34,20);ctx.fill();ctx.fillStyle='#b3986a';ell(4,3,22,12);ctx.fill();
    }else if(d.kind==='radpool'){
      ctx.fillStyle='rgba(120,255,80,0.75)';ell(0,0,26,15);ctx.fill();
      ctx.fillStyle='rgba(200,255,160,0.8)';ell(-4,-3,12,7);ctx.fill();
    }else if(d.kind==='wreck'){
      ctx.fillStyle='#6d5a4a';ctx.fillRect(-34,-11,68,22);
      ctx.fillStyle='#8a7a68';ctx.fillRect(-30,-8,52,16);
      ctx.fillStyle='#5a4636';ctx.beginPath();ctx.moveTo(22,-8);ctx.lineTo(46,0);ctx.lineTo(22,9);ctx.closePath();ctx.fill();
      ctx.fillStyle='#4a3a2c';ctx.fillRect(-34,-20,14,10);
    }else{ // rock
      ctx.fillStyle='#6f737c';ctx.beginPath();
      ctx.moveTo(-14,6);ctx.lineTo(-8,-9);ctx.lineTo(4,-13);ctx.lineTo(14,-4);ctx.lineTo(11,8);ctx.closePath();ctx.fill();
      ctx.fillStyle='#878c96';ctx.beginPath();ctx.moveTo(-8,-9);ctx.lineTo(4,-13);ctx.lineTo(8,0);ctx.lineTo(-4,0);ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
}
function nodeColor(type){return {stone:'#9aa0ab',metal:'#c98a5a',crystal:'#57c7ff',sand:'#e6cf9a',slime:'#7ddf64',ice:'#bfe9ff',thermal:'#ff9c42',radsand:'#8dff57',alloy:'#555c66',cell:'#ffd24d'}[type]||'#fff';}
function drawNodes(){
  const L=cam.x-VW/2-70,R=cam.x+VW/2+70,T=cam.y-VH/2-70,B=cam.y+VH/2+70;
  const nf=nightFactor(),t=G.time;
  const detector=G.player.equipped.detector&&hasItem('detector');
  for(const n of G.nodes){
    if(n.x<L||n.x>R||n.y<T||n.y>B)continue;
    const x=w2sx(n.x),y=w2sy(n.y);
    ctx.save();ctx.translate(x,y);ctx.rotate(n.seed);
    if(n.amt<=0){ctx.globalAlpha=0.35;}
    const c=nodeColor(n.type);
    if(n.type==='crystal'||n.type==='thermal'){
      const base=n.type==='crystal'?17:15;
      ctx.fillStyle=c;
      for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(i*11,-base*(1-Math.abs(i)*0.3));ctx.lineTo(i*11+8,8);ctx.lineTo(i*11-8,8);ctx.closePath();ctx.fill();}
      const glowA=n.type==='crystal'?0.16+nf*0.30:0.22+Math.sin(t*4+n.seed)*0.06;
      const g=ctx.createRadialGradient(0,0,2,0,0,52);g.addColorStop(0,'rgba(255,255,255,'+glowA+')');g.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,52,0,Math.PI*2);ctx.fill();
    }else if(n.type==='ice'){
      ctx.fillStyle='#d9f4ff';ctx.beginPath();ctx.moveTo(0,-22);ctx.lineTo(13,10);ctx.lineTo(-13,10);ctx.closePath();ctx.fill();
      ctx.fillStyle='#a8d8f0';ctx.beginPath();ctx.moveTo(12,-12);ctx.lineTo(22,10);ctx.lineTo(4,10);ctx.closePath();ctx.fill();
    }else if(n.type==='radsand'){
      ctx.fillStyle='#7fe84d';ell(0,2,24,12);ctx.fill();
      ctx.fillStyle='#c6ff9a';ell(-4,0,11,6);ctx.fill();
      ctx.fillStyle='#1d3a0d';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('☢',0,6);
    }else if(n.type==='sand'){
      ctx.fillStyle='#e6cf9a';ell(0,3,24,11);ctx.fill();ctx.fillStyle='#f4e3b5';ell(-4,0,13,6);ctx.fill();
      ctx.fillStyle='#ffd24d';for(let i=0;i<3;i++){ctx.beginPath();ctx.arc(-10+i*10,Math.sin(t*2+i)*2,1.8,0,7);ctx.fill();}
    }else if(n.type==='slime'){
      ctx.fillStyle='#5ec94a';ell(0,2,20,11);ctx.fill();ctx.fillStyle='#8fe87a';ctx.beginPath();ctx.arc(-5,-2,7,0,7);ctx.fill();ctx.beginPath();ctx.arc(8,1,5,0,7);ctx.fill();
    }else if(n.type==='metal'||n.type==='alloy'){
      ctx.fillStyle=n.type==='metal'?'#a86b42':'#4d545e';
      ctx.fillRect(-17,-8,34,16);ctx.fillRect(-11,-15,22,12);
      ctx.fillStyle=n.type==='metal'?'#c98a5a':'#6a727f';ctx.fillRect(-15,-6,28,5);
      ctx.beginPath();ctx.arc(13,-11,6,0,7);ctx.fill();
    }else if(n.type==='cell'){
      ctx.fillStyle='#ffd24d';ctx.fillRect(-8,-13,16,26);ctx.fillStyle='#8a6414';ctx.fillRect(-4,-18,8,6);
      ctx.fillStyle='#fff3b0';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText('⚡',0,5);
    }else{ // stone
      ctx.fillStyle='#8d939e';ctx.beginPath();ctx.moveTo(-17,8);ctx.lineTo(-9,-11);ctx.lineTo(6,-15);ctx.lineTo(17,-4);ctx.lineTo(13,10);ctx.closePath();ctx.fill();
      ctx.fillStyle='#aab0ba';ctx.beginPath();ctx.moveTo(-9,-11);ctx.lineTo(6,-15);ctx.lineTo(9,1);ctx.lineTo(-4,1);ctx.closePath();ctx.fill();
    }
    ctx.restore();
    if(n.amt>0&&detector){
      ctx.strokeStyle='rgba(255,210,77,0.9)';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(x,y-26+Math.sin(t*3+n.seed)*3,6,0,7);ctx.stroke();
      ctx.fillStyle='#ffd24d';ctx.font='11px sans-serif';ctx.textAlign='center';ctx.fillText(RES[n.type]?RES[n.type].icon:'',x,y-38+Math.sin(t*3+n.seed)*3);
    }
    if(n.amt>1&&dist(n.x,n.y,G.player.x,G.player.y)<260){
      ctx.fillStyle='rgba(255,255,255,0.85)';ctx.font='bold 10px sans-serif';ctx.textAlign='center';
      ctx.fillText('×'+n.amt,x,y+24);
    }
  }
}
function drawObelisk(k,x,y,on,color){
  const sx=w2sx(x),sy=w2sy(y);
  ctx.save();ctx.translate(sx,sy);
  ctx.fillStyle='rgba(0,0,0,0.3)';ell(0,16,34,13);ctx.fill();
  ctx.fillStyle='#4c5260';ctx.fillRect(-24,-4,48,20);
  ctx.fillStyle='#666e7d';ctx.fillRect(-18,-10,36,10);
  const pulse=on?0.75+Math.sin(G.time*3)*0.25:0.35;
  ctx.fillStyle=on?color:'#5a6474';
  ctx.beginPath();ctx.moveTo(0,-92);ctx.lineTo(17,-18);ctx.lineTo(6,2);ctx.lineTo(-6,2);ctx.lineTo(-17,-18);ctx.closePath();ctx.fill();
  ctx.fillStyle=on?'rgba(255,255,255,0.85)':'rgba(255,255,255,0.25)';
  ctx.beginPath();ctx.moveTo(0,-92);ctx.lineTo(8,-20);ctx.lineTo(-8,-20);ctx.closePath();ctx.fill();
  ctx.restore();
  if(on){
    const g=ctx.createLinearGradient(0,sy-92,0,sy-360);
    g.addColorStop(0,'rgba(255,255,255,'+(0.5*pulse)+')');g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;ctx.fillRect(sx-3,sy-360,6,270);
    ctx.fillStyle=color;ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('АКТИВЕН',sx,sy-104);
  }else{
    ctx.fillStyle='rgba(255,255,255,0.8)';ctx.font='bold 12px sans-serif';ctx.textAlign='center';
    if(dist(x,y,G.player.x,G.player.y)<420)ctx.fillText('[E] 50 эл',sx,sy-102);
  }
}
function drawTransmitter(){
  const tr=G.transmitter,x=w2sx(tr.x),y=w2sy(tr.y);
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle='rgba(0,0,0,0.35)';ell(0,26,66,22);ctx.fill();
  ctx.fillStyle='#3d4452';ctx.fillRect(-52,8,104,26);
  ctx.fillStyle='#556072';ctx.fillRect(-44,2,88,12);
  // мачта и тарелка
  ctx.strokeStyle='#9aa5b8';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0,8);ctx.lineTo(0,-58);ctx.stroke();
  ctx.save();ctx.translate(0,-58);ctx.rotate(Math.sin(G.time*0.6)*0.7);
  ctx.fillStyle='#c7d2e4';ctx.beginPath();ctx.arc(0,0,30,Math.PI*0.15,Math.PI*1.35);ctx.lineTo(0,0);ctx.closePath();ctx.fill();
  ctx.fillStyle='#8fa0ba';ctx.beginPath();ctx.arc(0,0,18,Math.PI*0.2,Math.PI*1.3);ctx.lineTo(0,0);ctx.closePath();ctx.fill();
  ctx.restore();
  ctx.fillStyle=tr.built?'#4dff7a':'#ff5c5c';ctx.beginPath();ctx.arc(0,-66,5,0,7);ctx.fill();
  if(tr.defending){
    const rr=70+((G.time*60)%140);
    ctx.strokeStyle='rgba(255,92,92,'+(1-((G.time*60)%140)/140)*0.7+')';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(0,0,rr,0,7);ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle='#eaf2ff';ctx.font='bold 13px sans-serif';ctx.textAlign='center';
  ctx.fillText('📡 «ОРИОН»'+(tr.built?' · ХП '+Math.ceil(tr.hp):' · повреждён'),x,y-84);
  if(tr.built&&(tr.hp<1000||tr.defending)){
    ctx.fillStyle='#222c3d';ctx.fillRect(x-55,y+40,110,10);
    ctx.fillStyle=tr.hp>400?'#4dff7a':'#ff5c5c';ctx.fillRect(x-53,y+42,106*clamp(tr.hp/1000,0,1),6);
  }
}

/* ---------- Рендер построек и сущностей ---------- */
function drawBuildingSprite(b){
  const def=BUILD_MAP[b.type];
  const x=w2sx(b.x),y=w2sy(b.y),w=b.w,h=b.h;
  ctx.save();ctx.translate(x,y);
  if(b.built<1)ctx.globalAlpha=0.55;
  // тень
  ctx.fillStyle='rgba(0,0,0,0.28)';ell(3,h/2+4,w*0.52,h*0.22);ctx.fill();
  if(b.type==='lander'){
    ctx.fillStyle='#8a93a5';ctx.fillRect(-w/2,-h/2+18,w,h-26);
    ctx.fillStyle='#aab3c5';ctx.fillRect(-w/2+8,-h/2+8,w-24,h-34);
    ctx.fillStyle='#c8d2e2';ctx.beginPath();ctx.moveTo(w/2-16,-h/2+10);ctx.lineTo(w/2+22,4);ctx.lineTo(w/2-16,h/2-16);ctx.closePath();ctx.fill();
    ctx.fillStyle='#5b6577';ctx.fillRect(-w/2-26,-16,26,32);
    ctx.fillStyle='#39415a';for(let i=0;i<4;i++)ctx.fillRect(-w/2-22+i*6,-13,3,26);
    ctx.fillStyle='#ffb347';ctx.beginPath();ctx.arc(-20,-6,6,0,7);ctx.fill();
    if(Math.sin(G.time*4)>0){ctx.fillStyle='#ff5c5c';ctx.beginPath();ctx.arc(w/2-30,-h/2+16,4,0,7);ctx.fill();}
    ctx.fillStyle='#39415a';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillText('ГОРИЗОНТ-7 ⚡+40',0,h/2+16);
    ctx.restore();return;
  }
  const kind=def?def.kind:'';
  const hpFrac=b.hp/b.maxHp;
  if(def&&def.floor&&!['shelf'].includes(b.type)){
    ctx.fillStyle=b.type==='floorH'?'#54606e':'#767c88';ctx.fillRect(-w/2,-h/2,w,h);
    ctx.strokeStyle=b.type==='floorH'?'rgba(87,199,255,0.85)':'rgba(40,44,52,0.55)';ctx.lineWidth=2;ctx.strokeRect(-w/2+2,-h/2+2,w-4,h-4);
    ctx.strokeStyle='rgba(255,255,255,0.16)';ctx.beginPath();ctx.moveTo(0,-h/2);ctx.lineTo(0,h/2);ctx.moveTo(-w/2,0);ctx.lineTo(w/2,0);ctx.stroke();
    if(b.type==='stairs'){ctx.strokeStyle='#3d4452';for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(-w/2+4,i*h/4);ctx.lineTo(w/2-4,i*h/4);ctx.stroke();}}
    if(b.type==='rail'){ctx.fillStyle='#9aa5b8';ctx.fillRect(-w/2,-3,w,6);}
    if(b.type==='wireline'){ctx.strokeStyle='#d98a4a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-w/2,4);ctx.lineTo(w/2,-4);ctx.stroke();}
    ctx.restore();return;
  }
  ctx.fillStyle='#4d5566';ctx.fillRect(-w/2,-h/2,w,h);
  ctx.fillStyle='#6b7486';ctx.fillRect(-w/2+3,-h/2+3,w-6,h-6);
  switch(kind){
    case 'wall': case 'wallH': case 'glassW': case 'column':{
      if(kind==='glassW'){ctx.fillStyle='rgba(150,220,255,0.38)';ctx.fillRect(-w/2+4,-h/2+4,w-8,h-8);}
      ctx.strokeStyle=kind==='wallH'?'#57c7ff':(kind==='column'?'#9aa5b8':'#39415a');ctx.lineWidth=3;ctx.strokeRect(-w/2+2,-h/2+2,w-4,h-4);
      ctx.strokeStyle='rgba(30,34,44,0.5)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-w/2+4,0);ctx.lineTo(w/2-4,0);ctx.stroke();
      if(b.type==='wallR'){ctx.fillStyle='#39415a';for(const [rx,ry] of [[-14,-14],[14,-14],[-14,14],[14,14]]){ctx.beginPath();ctx.arc(rx,ry,3,0,7);ctx.fill();}}
      if(kind==='wallH'){ctx.fillStyle='#8ef';ctx.beginPath();ctx.arc(0,-h/2+6,2.5,0,7);ctx.fill();ctx.beginPath();ctx.arc(0,h/2-6,2.5,0,7);ctx.fill();}
      if(kind==='column'){ctx.beginPath();ctx.arc(0,0,w*0.32,0,7);ctx.fillStyle='#8d97a8';ctx.fill();ctx.stroke();}
      break;}
    case 'door': case 'doorH':{
      ctx.fillStyle='#141a26';ctx.fillRect(-w/2+5,-h/2+5,w-10,h-10);
      const oa=b.openAnim||0;
      ctx.fillStyle=kind==='doorH'?'#3f8fb8':'#8a6a45';
      if(w>=h)ctx.fillRect(-w/2+6-oa*(w*0.62),-h/2+7,w*0.66,h-14);
      else ctx.fillRect(-w/2+7,-h/2+6-oa*(h*0.62),w-14,h*0.66);
      ctx.strokeStyle=kind==='doorH'?'#57c7ff':'#39415a';ctx.lineWidth=3;ctx.strokeRect(-w/2+2,-h/2+2,w-4,h-4);
      if(kind==='doorH'){ctx.fillStyle=b.isOpen?'#4dff7a':'#ff5c5c';ctx.beginPath();ctx.arc(w/2-7,-h/2+7,3,0,7);ctx.fill();}
      break;}
    case 'bed':{
      ctx.fillStyle='#3a5a8c';ctx.fillRect(-w/2+4,-h/2+4,w-8,h-8);
      ctx.fillStyle='#dfe8ff';ctx.fillRect(-w/2+8,-h/2+8,w-16,18);
      ctx.fillStyle='#7aa2d9';ctx.fillRect(-w/2+7,h/2-20,w-14,16);
      break;}
    case 'chest':{
      ctx.fillStyle='#7a5a34';ctx.fillRect(-w/2+3,-h/2+5,w-6,h-8);
      ctx.fillStyle='#a87f4a';ctx.fillRect(-w/2+3,-h/2+5,w-6,12);
      ctx.fillStyle='#ffd24d';ctx.fillRect(-4,-4,8,12);
      const sn=Object.values(b.storage||{}).reduce((s,v)=>s+v,0);
      if(sn>0){ctx.fillStyle='#ffd24d';ctx.font='bold 11px sans-serif';ctx.fillText('📦'+sn,0,-h/2-6);}
      break;}
    case 'furn':{
      ctx.fillStyle='#6b4f36';ctx.fillRect(-w/2+4,-h/2+4,w-8,h-8);
      ctx.font='18px sans-serif';ctx.textAlign='center';ctx.fillText(def.icon,0,6);
      break;}
    case 'lamp':{
      ctx.strokeStyle='#9aa5b8';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(0,-h/2+8);ctx.stroke();
      ctx.fillStyle=b.active?'#ffe27a':'#6a727f';ctx.beginPath();ctx.arc(0,-h/2+6,b.type==='flood'?9:7,0,7);ctx.fill();
      break;}
    case 'alarm':{
      ctx.fillStyle='#a33';ctx.beginPath();ctx.arc(0,0,13,0,7);ctx.fill();
      if(b.active&&Math.sin(G.time*9)>0){ctx.fillStyle='#ff5c5c';ctx.beginPath();ctx.arc(0,0,8,0,7);ctx.fill();}
      break;}
    case 'camera':{
      ctx.fillStyle='#2c3444';ctx.fillRect(-10,-8,20,16);
      ctx.fillStyle=b.active?'#57c7ff':'#556';ctx.beginPath();ctx.arc(0,0,5,0,7);ctx.fill();
      break;}
    case 'monitor':{
      ctx.fillStyle='#0c1420';ctx.fillRect(-w/2+4,-h/2+4,w-8,h-8);
      ctx.strokeStyle='#2b6cb0';ctx.strokeRect(-w/2+4,-h/2+4,w-8,h-8);
      if(b.active){
        ctx.fillStyle='#4dff7a';
        for(const m of G.mobs){if(m.hp>0&&dist(m.x,m.y,b.x,b.y)<850){const mx=(m.x-b.x)/850*w*0.45,my=(m.y-b.y)/850*h*0.45;ctx.beginPath();ctx.arc(mx,my,2.5,0,7);ctx.fill();}}
        ctx.fillStyle='#8ef';ctx.font='9px sans-serif';ctx.textAlign='center';ctx.fillText('CAM ● REC',0,h/2-6);
      }
      break;}
    case 'solar':{
      ctx.fillStyle='#5b4a36';ctx.fillRect(-6,4,12,h/2);
      ctx.fillStyle='#1d4e89';ctx.beginPath();ctx.moveTo(-w/2,-h/4);ctx.lineTo(w/2,-h/2);ctx.lineTo(w/2,h/4);ctx.lineTo(-w/2,h/2);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#57c7ff';ctx.lineWidth=1.5;
      for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(-w/2+ i*w/4,-h/4 - i*h/16);ctx.lineTo(-w/2+i*w/4,h/2-i*h/16);ctx.stroke();}
      ctx.beginPath();ctx.moveTo(-w/2,0);ctx.lineTo(w/2,0);ctx.stroke();
      if(sunFactor()>0.2){ctx.fillStyle='rgba(255,226,122,0.25)';ctx.fillRect(-w/3,-h/3,w/2.4,10);}
      break;}
    case 'thermalG': case 'radioG':{
      ctx.fillStyle='#6b3a2a';ctx.fillRect(-w/2+5,-h/2+8,w-10,h-14);
      ctx.fillStyle=kind==='thermalG'?'#ff9c42':'#8dff57';ctx.beginPath();ctx.arc(0,4,11,0,7);ctx.fill();
      ctx.fillStyle='#2c211c';ctx.fillRect(-6,-h/2+2,12,14);
      ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText(kind==='thermalG'?'♨':'☢',0,9);
      break;}
    case 'battery':{
      ctx.fillStyle='#31517a';ctx.fillRect(-w/2+4,-h/2+5,w-8,h-10);
      ctx.fillStyle='#222c3d';ctx.fillRect(-6,-h/2-2,12,7);
      const fr=G.baseE.cap?G.baseE.stored/G.baseE.cap:0;
      ctx.fillStyle='#16324f';ctx.fillRect(-w/2+9,2,w-18,12);
      ctx.fillStyle=fr>0.25?'#4dff7a':'#ffd24d';ctx.fillRect(-w/2+10,3,(w-20)*fr,10);
      ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText('⚡'+Math.round(fr*100)+'%',0,-6);
      break;}
    case 'distrib':{
      ctx.fillStyle='#3d4a63';ctx.fillRect(-w/2+4,-h/2+4,w-8,h-8);
      ctx.fillStyle=b.built>=1&&Math.sin(G.time*5)>0?'#4dff7a':'#8a9410';ctx.beginPath();ctx.arc(-12,-8,4,0,7);ctx.fill();
      ctx.fillStyle='#ffd24d';ctx.beginPath();ctx.arc(10,-8,4,0,7);ctx.fill();
      ctx.font='15px sans-serif';ctx.textAlign='center';ctx.fillText('🎛️',0,14);
      break;}
    case 'o2gen':{
      ctx.fillStyle='#7fb8d9';ctx.fillRect(-16,-h/2+6,13,h-12);ctx.fillRect(3,-h/2+6,13,h-12);
      ctx.fillStyle='rgba(255,255,255,0.55)';
      for(let i=0;i<3;i++){const yy=-h/2+10+((G.time*22+i*17)%(h-20));ctx.beginPath();ctx.arc(-9,yy,2.6,0,7);ctx.fill();ctx.beginPath();ctx.arc(9,yy+5,2.6,0,7);ctx.fill();}
      break;}
    case 'co2f':{
      ctx.fillStyle='#5a6a7d';ctx.fillRect(-w/2+5,-h/2+5,w-10,h-10);
      ctx.strokeStyle='#2c3444';for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(-w/2+10,i*12);ctx.lineTo(w/2-10,i*12);ctx.stroke();}
      break;}
    case 'heater':{
      ctx.fillStyle='#5a3a2a';ctx.fillRect(-w/2+4,-h/2+4,w-8,h-8);
      if(b.active){ctx.strokeStyle='#ff9c42';ctx.lineWidth=3;for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(-w/2+9,i*10);ctx.lineTo(w/2-9,i*10);ctx.stroke();}}
      break;}
    case 'condenser':{
      ctx.fillStyle='#4a7a9c';ctx.fillRect(-w/2+5,-h/2+5,w-10,h-10);
      ctx.font='20px sans-serif';ctx.textAlign='center';ctx.fillStyle='#bfe9ff';ctx.fillText('💧',0,7);
      break;}
    case 'repairSt':{
      ctx.fillStyle='#d8e2f2';ctx.fillRect(-w/2+4,-h/2+4,w-8,h-8);
      ctx.fillStyle='#e33';ctx.fillRect(-5,-15,10,30);ctx.fillRect(-15,-5,30,10);
      break;}
    case 'sensor':{
      ctx.fillStyle='#39415a';ctx.fillRect(-4,-10,8,22);
      ctx.fillStyle=b.active&&Math.sin(G.time*6)>0?'#4dff7a':'#888';ctx.beginPath();ctx.arc(0,-13,5,0,7);ctx.fill();
      break;}
    case 'processor':{
      ctx.fillStyle='#3f6b35';ctx.beginPath();ctx.moveTo(-w/2+6,h/2-6);ctx.lineTo(-w/3,-h/2+8);ctx.lineTo(w/3,-h/2+8);ctx.lineTo(w/2-6,h/2-6);ctx.closePath();ctx.fill();
      ctx.font='20px sans-serif';ctx.textAlign='center';ctx.fillText('♻️',0,6);
      if(G.corpseQueue>0){ctx.fillStyle='#8fe87a';ctx.font='bold 11px sans-serif';ctx.fillText('туш: '+G.corpseQueue,0,-h/2-5);}
      break;}
    default:{ // станции добычи и переработки
      const cols={drill:'#8a7a4a',separator:'#5a6a8c',extractor:'#2b6a8f',sandfilter:'#9c8658',icedrill:'#6a9cc4',smelter:'#8c4a2b',compressor:'#5a7a4a',glassSt:'#4a7a8c',chem:'#6a4a8c',loom:'#8c5a7a',assembler:'#4a5a8c'};
      ctx.fillStyle=cols[kind]||'#66707f';ctx.fillRect(-w/2+4,-h/2+6,w-8,h-12);
      ctx.fillStyle='rgba(255,255,255,0.13)';ctx.fillRect(-w/2+4,-h/2+6,w-8,10);
      if(kind==='drill'){ctx.strokeStyle='#2c211c';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,-h/2+4);ctx.lineTo(0,h/2-16);ctx.stroke();ctx.fillStyle='#c7d2e4';ctx.beginPath();ctx.moveTo(-7,h/2-16);ctx.lineTo(7,h/2-16);ctx.lineTo(0,h/2-4);ctx.closePath();ctx.fill();}
      if(kind==='smelter'||kind==='glassSt'){ctx.fillStyle='#2c211c';ctx.fillRect(w/2-16,-h/2-4,10,20);if(b.active&&Math.sin(G.time*7+ b.uid)>0){ctx.fillStyle='rgba(255,140,66,0.8)';ctx.beginPath();ctx.arc(w/2-11,-h/2-8,4,0,7);ctx.fill();}}
      ctx.font='26px sans-serif';ctx.textAlign='center';ctx.fillText(def.icon,0,4);
      // прогресс цикла
      if(def.prod&&b.active&&bufferTotal(b)<20){
        const cyc=def.prod.cycle*CRAFT_TIME_SCALE,fr=clamp(b.timer/cyc,0,1);
        ctx.fillStyle='#101826';ctx.fillRect(-w/2+6,h/2-4,w-12,7);
        ctx.fillStyle='#57c7ff';ctx.fillRect(-w/2+7,h/2-3,(w-14)*fr,5);
      }
      break;}
  }
  // индикатор питания
  if(def&&(def.e>0||def.gen)){
    ctx.fillStyle=b.active?'#4dff7a':'#ff5c5c';ctx.beginPath();ctx.arc(w/2-7,-h/2+7,4,0,7);ctx.fill();
  }
  if(def&&def.prod&&bufferTotal(b)>0){
    ctx.fillStyle='#ffd24d';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText('📦'+bufferTotal(b),0,-h/2-6);
  }
  // строительство
  if(b.built<1){
    ctx.strokeStyle='#ffd24d';ctx.lineWidth=2;ctx.strokeRect(-w/2-3,-h/2-3,w+6,h+6);
    ctx.fillStyle='#101826';ctx.fillRect(-w/2,-h/2-16,w,8);
    ctx.fillStyle='#ffd24d';ctx.fillRect(-w/2+1,-h/2-15,(w-2)*b.built,6);
  }
  ctx.restore();
  // полоса прочности
  if(b.hp<b.maxHp*0.65&&dist(b.x,b.y,G.player.x,G.player.y)<600){
    ctx.fillStyle='#101826';ctx.fillRect(x-w/2,y-h/2-13,w,6);
    ctx.fillStyle=hpFrac>0.35?'#4dff7a':'#ff5c5c';ctx.fillRect(x-w/2+1,y-h/2-12,(w-2)*clamp(hpFrac,0,1),4);
  }
}
function drawBuildings(){
  const L=cam.x-VW/2-160,R=cam.x+VW/2+160,T=cam.y-VH/2-160,B=cam.y+VH/2+160;
  const vis=b=>b.x+b.w/2>L&&b.x-b.w/2<R&&b.y+b.h/2>T&&b.y-b.h/2<B;
  for(const b of G.buildings){const d=BUILD_MAP[b.type];if(d&&d.floor&&vis(b))drawBuildingSprite(b);}
  const others=G.buildings.filter(b=>{const d=BUILD_MAP[b.type];return !(d&&d.floor);}).sort((a,b)=>a.y-b.y);
  for(const b of others)if(vis(b))drawBuildingSprite(b);
  if(selectedBuilding&&G.buildings.includes(selectedBuilding)){
    const b=selectedBuilding,x=w2sx(b.x),y=w2sy(b.y);
    ctx.strokeStyle='#ffd24d';ctx.lineWidth=2.5;ctx.setLineDash([8,6]);ctx.lineDashOffset=-G.time*30;
    ctx.strokeRect(x-b.w/2-6,y-b.h/2-6,b.w+12,b.h+12);ctx.setLineDash([]);
  }
}
function drawPlacementPreview(){
  if(!buildSel||!G.started)return;
  const pl=placementAt(mouse.wx,mouse.wy);if(!pl)return;
  const x=w2sx(pl.x),y=w2sy(pl.y);
  if(pl.def.e>0||pl.def.gen||pl.def.prod){
    for(const b of G.buildings){if(b.type==='lander'||b.type==='distrib'){ctx.strokeStyle=hubNear(pl.x,pl.y)?'rgba(77,255,122,0.5)':'rgba(255,92,92,0.5)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(w2sx(b.x),w2sy(b.y),850,0,7);ctx.stroke();}}
  }
  ctx.fillStyle=pl.ok?'rgba(77,255,122,0.35)':'rgba(255,60,60,0.4)';
  ctx.fillRect(x-pl.w/2,y-pl.h/2,pl.w,pl.h);
  ctx.strokeStyle=pl.ok?'#4dff7a':'#ff5c5c';ctx.lineWidth=2.5;ctx.strokeRect(x-pl.w/2,y-pl.h/2,pl.w,pl.h);
  ctx.font='bold 13px sans-serif';ctx.textAlign='center';
  const msg=pl.ok?(pl.warn||('🏗️ '+pl.def.name+' — ЛКМ поставить')):'⛔ '+pl.reason;
  ctx.fillStyle='rgba(5,8,16,0.85)';const tw=ctx.measureText(msg).width+18;
  ctx.fillRect(x-tw/2,y-pl.h/2-34,tw,22);
  ctx.fillStyle=pl.ok?'#dfe8ff':'#ff9c9c';ctx.fillText(msg,x,y-pl.h/2-19);
}
function drawMisc(){
  const t=G.time;
  // сундуки
  for(const c of G.chests){
    const x=w2sx(c.x),y=w2sy(c.y);if(x<-80||x>VW+80||y<-80||y>VH+80)continue;
    const ready=!c.openedDay||(G.day-c.openedDay>=3);
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle='rgba(0,0,0,0.3)';ell(0,12,26,9);ctx.fill();
    ctx.fillStyle=ready?'#8a5a34':'#5f5a52';ctx.fillRect(-24,-14,48,26);
    ctx.fillStyle=ready?'#a87f4a':'#7a756a';ctx.fillRect(-24,-14,48,10);
    if(!ready){ctx.save();ctx.translate(-24,-14);ctx.rotate(-0.5);ctx.fillStyle='#6a655c';ctx.fillRect(0,-8,48,10);ctx.restore();}
    ctx.fillStyle='#ffd24d';ctx.fillRect(-4,-6,8,11);
    if(ready&&Math.sin(t*3+c.id)>0.4){ctx.fillStyle='#ffe27a';ctx.font='16px sans-serif';ctx.textAlign='center';ctx.fillText('✨',16,-18);}
    ctx.restore();
  }
  // дневники
  for(const d of G.diaries){
    if(d.done)continue;
    const x=w2sx(d.x),y=w2sy(d.y);if(x<-60||x>VW+60||y<-60||y>VH+60)continue;
    ctx.save();ctx.translate(x,y+Math.sin(t*2.4+d.x)*3);
    ctx.font='27px sans-serif';ctx.textAlign='center';ctx.fillText('📓',0,8);
    ctx.strokeStyle='rgba(255,210,77,'+(0.5+Math.sin(t*3)*0.3)+')';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,21,0,7);ctx.stroke();
    ctx.restore();
  }
  // артефакты
  for(const a of (G.artifactSpots||[])){
    const x=w2sx(a.x),y=w2sy(a.y);if(x<-60||x>VW+60||y<-100||y>VH+60)continue;
    const yy=y+Math.sin(t*2+a.x)*5;
    ctx.strokeStyle='rgba(255,210,77,0.75)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,yy,19+Math.sin(t*4)*4,0,7);ctx.stroke();
    ctx.font='28px sans-serif';ctx.textAlign='center';ctx.fillText('✨',x,yy+9);
    ctx.fillStyle='#ffd24d';ctx.font='bold 11px sans-serif';ctx.fillText('АРТЕФАКТ',x,yy-30);
  }
  // портал аномалии
  if(G.portal){
    const x=w2sx(G.portal.x),y=w2sy(G.portal.y);
    if(x>-140&&x<VW+140&&y>-140&&y<VH+140){
      ctx.save();ctx.translate(x,y);
      for(let i=0;i<3;i++){ctx.strokeStyle='rgba(176,123,255,'+(0.8-i*0.2)+')';ctx.lineWidth=4-i;ctx.beginPath();ctx.arc(0,0,34-i*9,t*1.5+i,t*1.5+i+4.2);ctx.stroke();}
      const g=ctx.createRadialGradient(0,0,2,0,0,44);g.addColorStop(0,'rgba(255,255,255,0.85)');g.addColorStop(1,'rgba(139,92,255,0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,44,0,7);ctx.fill();
      ctx.fillStyle='#e9d5ff';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('🌀 АНОМАЛИЯ',0,-54);
      ctx.restore();
    }
  }
  // торговец
  if(G.trader){
    const x=w2sx(G.trader.x),y=w2sy(G.trader.y);
    if(x>-160&&x<VW+160&&y>-160&&y<VH+160){
      ctx.save();ctx.translate(x,y);
      ctx.fillStyle='rgba(0,0,0,0.35)';ell(6,30,54,16);ctx.fill();
      ctx.fillStyle='#c7d2e4';ctx.beginPath();ctx.moveTo(0,-62);ctx.lineTo(26,24);ctx.lineTo(-26,24);ctx.closePath();ctx.fill();
      ctx.fillStyle='#8fa0ba';ctx.beginPath();ctx.moveTo(0,-62);ctx.lineTo(26,24);ctx.lineTo(0,24);ctx.closePath();ctx.fill();
      ctx.fillStyle='#57c7ff';ctx.beginPath();ctx.arc(0,-14,9,0,7);ctx.fill();
      ctx.fillStyle='#e07f13';ctx.fillRect(-30,16,12,16);ctx.fillRect(18,16,12,16);
      if(Math.sin(t*5)>0){ctx.fillStyle='#ff5c5c';ctx.beginPath();ctx.arc(0,-52,4,0,7);ctx.fill();}
      ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillStyle='#ffe9a8';ctx.fillText('🚀 ТОРГОВЕЦ',0,50);
      ctx.restore();
    }
  }
  // спасательный корабль в финале
  if(G.questStage===8&&!G.endless){
    const fr=clamp(G.winT/24,0,1),e=1-Math.pow(1-fr,2);
    const sx2=lerp(G.transmitter.x-1100,G.transmitter.x+150,e),sy2=lerp(G.transmitter.y-520,G.transmitter.y-190,e);
    const x=w2sx(sx2),y=w2sy(sy2);
    ctx.save();ctx.translate(x,y);ctx.rotate(0.5);
    ctx.fillStyle='rgba(0,0,0,0.25)';ell(30,90-fr*40,52,15);ctx.fill();
    ctx.fillStyle='#dfe8ff';ctx.beginPath();ctx.moveTo(52,0);ctx.lineTo(10,-20);ctx.lineTo(-34,-13);ctx.lineTo(-44,0);ctx.lineTo(-34,13);ctx.lineTo(10,20);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e07f13';ctx.fillRect(-30,-20,20,8);ctx.fillRect(-30,12,20,8);
    ctx.fillStyle='#57c7ff';ctx.beginPath();ctx.arc(16,0,8,0,7);ctx.fill();
    const fl=14+Math.sin(t*31)*5;
    ctx.fillStyle='rgba(255,156,66,0.9)';ctx.beginPath();ctx.moveTo(-44,0);ctx.lineTo(-44-fl,-6);ctx.lineTo(-44-fl,6);ctx.closePath();ctx.fill();
    ctx.restore();
    ctx.fillStyle='#ffe9a8';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText('🚀 Спасательный корабль приближается…',x,y-44);
  }
}
function drawMob(m){
  const x=w2sx(m.x),y=w2sy(m.y);
  if(x<-90||x>VW+90||y<-90||y>VH+90)return;
  // телеграф слэма босса
  if(m.isBoss&&m.slamPhase===1){
    const tx=w2sx(m.slamX),ty=w2sy(m.slamY);
    ctx.strokeStyle='rgba(255,60,60,0.9)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(tx,ty,145,0,7);ctx.stroke();
    ctx.fillStyle='rgba(255,60,60,0.22)';ctx.beginPath();ctx.arc(tx,ty,145*clamp(1-m.slamTimer,0,1),0,7);ctx.fill();
  }
  ctx.save();ctx.translate(x,y);
  const flying=m.type==='eagle';
  ctx.fillStyle='rgba(0,0,0,0.3)';
  if(flying)ell(8,20+Math.sin(m.anim*3)*4,m.r*0.9,m.r*0.4);else ell(0,m.r*0.55,m.r*0.95,m.r*0.42);
  ctx.fill();
  const flash=m.flashT>0;
  const bodyC=flash?'#ffffff':m.color;
  const face=Math.atan2(m.vy,m.vx);
  if(m.type==='crab'&&m.state==='hidden'){
    ctx.rotate(m.seed||0);
    ctx.fillStyle='#7d7466';ctx.beginPath();ctx.moveTo(-20,8);ctx.lineTo(-10,-12);ctx.lineTo(6,-16);ctx.lineTo(19,-5);ctx.lineTo(14,10);ctx.closePath();ctx.fill();
    ctx.fillStyle='#8f8576';ctx.beginPath();ctx.moveTo(-10,-12);ctx.lineTo(6,-16);ctx.lineTo(9,0);ctx.lineTo(-5,0);ctx.closePath();ctx.fill();
    ctx.restore();return;
  }
  ctx.rotate(face);
  if(m.type==='crab'){
    ctx.strokeStyle=bodyC;ctx.lineWidth=4;
    for(const s of [-1,1])for(let i=0;i<3;i++){const a=s*(0.7+i*0.35)+Math.sin(m.anim*10+i)*0.2;
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*30,Math.sin(a)*30);ctx.stroke();}
    ctx.fillStyle=bodyC;ell(0,0,22,16);ctx.fill();
    const snap=Math.sin(m.anim*6)>0.3?8:3;
    ctx.beginPath();ctx.arc(20,-15,9+snap,0,7);ctx.fill();ctx.beginPath();ctx.arc(20,15,9+snap,0,7);ctx.fill();
    ctx.fillStyle='#ff5c5c';ctx.beginPath();ctx.arc(17,-6,3,0,7);ctx.fill();ctx.beginPath();ctx.arc(17,6,3,0,7);ctx.fill();
  }else if(m.type==='golem'||m.type==='goldgolem'||m.isBoss){
    const s=m.isBoss?1.7:(m.type==='goldgolem'?1.25:1);
    ctx.scale(s,s);
    ctx.fillStyle=bodyC;
    // ноги
    const sw=Math.sin(m.anim*5)*7;
    ctx.fillRect(-14+sw,-16,11,15);ctx.fillRect(-16-sw,3,11,15);
    // плечи и руки
    ctx.beginPath();ctx.moveTo(12,-26);ctx.lineTo(26,-14+sw);ctx.lineTo(18,-6);ctx.lineTo(8,-12);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(12,26);ctx.lineTo(26,14-sw);ctx.lineTo(18,6);ctx.lineTo(8,12);ctx.closePath();ctx.fill();
    // торс
    ctx.beginPath();ctx.moveTo(16,0);ctx.lineTo(6,-20);ctx.lineTo(-16,-15);ctx.lineTo(-18,0);ctx.lineTo(-16,15);ctx.lineTo(6,20);ctx.closePath();ctx.fill();
    ctx.fillStyle=m.type==='goldgolem'?'#ffe27a':'#57c7ff';
    ctx.beginPath();ctx.moveTo(9,0);ctx.lineTo(0,-8);ctx.lineTo(-9,0);ctx.lineTo(0,8);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.9)';ctx.beginPath();ctx.arc(2,0,3,0,7);ctx.fill();
    if(m.isBoss){ctx.fillStyle='#57c7ff';for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(-8,i*12-8);ctx.lineTo(2,i*12);ctx.lineTo(-8,i*12+8);ctx.closePath();ctx.fill();}}
  }else if(m.type==='eagle'){
    const flap=Math.sin(m.anim*11)*16;
    ctx.fillStyle=bodyC;
    ctx.beginPath();ctx.moveTo(2,0);ctx.lineTo(-8,-30-flap);ctx.lineTo(-22,-12);ctx.lineTo(-6,-2);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(2,0);ctx.lineTo(-8,30+flap);ctx.lineTo(-22,12);ctx.lineTo(-6,2);ctx.closePath();ctx.fill();
    ell(4,0,20,10);ctx.fill();
    ctx.fillStyle='#ffd24d';ctx.beginPath();ctx.moveTo(22,-4);ctx.lineTo(32,0);ctx.lineTo(22,4);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ff5c5c';ctx.beginPath();ctx.arc(14,-4,2.6,0,7);ctx.fill();ctx.beginPath();ctx.arc(14,4,2.6,0,7);ctx.fill();
    ctx.fillStyle='#8a93a5';ctx.fillRect(-14,-11,10,22);
  }else if(m.type==='shark'){
    const onLand=!inWater(m.x,m.y);
    ctx.rotate(onLand?Math.sin(m.anim*8)*0.18:0);
    ctx.fillStyle=bodyC;
    ctx.beginPath();ctx.moveTo(28,0);ctx.lineTo(4,-15);ctx.lineTo(-24,-10+Math.sin(m.anim*7)*4);ctx.lineTo(-17,0);ctx.lineTo(-24,10-Math.sin(m.anim*7)*4);ctx.lineTo(4,15);ctx.closePath();ctx.fill();
    ctx.fillStyle='#ff5c5c';ctx.beginPath();ctx.moveTo(16,-10);ctx.lineTo(8,-24);ctx.lineTo(2,-9);ctx.closePath();ctx.fill();
    ctx.fillStyle='#fff';for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(20-i*4,-3);ctx.lineTo(17-i*4,0);ctx.lineTo(20-i*4,3);ctx.closePath();ctx.fill();}
    ctx.restore();
    if(onLand){ctx.fillStyle='rgba(125,212,255,0.5)';for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(x-16+i*8,y+14,3,0,7);ctx.fill();}}
    drawMobBar(m,x,y);return;
  }else if(m.type==='night'){
    const flap=Math.sin(m.anim*16)*11;
    ctx.fillStyle=bodyC;
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-12,-20-flap);ctx.lineTo(-4,-3);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-12,20+flap);ctx.lineTo(-4,3);ctx.closePath();ctx.fill();
    ell(2,0,13,9);ctx.fill();
    ctx.fillStyle='#ffe27a';ctx.beginPath();ctx.arc(8,-4,2.4,0,7);ctx.fill();ctx.beginPath();ctx.arc(8,4,2.4,0,7);ctx.fill();
  }
  ctx.restore();
  // щит босса
  if(m.isBoss&&!G.obelisk.green&&!G.bossDefeated){
    ctx.strokeStyle='rgba(87,199,255,'+(0.5+Math.sin(G.time*4)*0.25)+')';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(x,y,m.r+26+Math.sin(G.time*3)*4,0,7);ctx.stroke();
  }
  if(m.stunT>0){ctx.font='17px sans-serif';ctx.textAlign='center';ctx.fillText('💫',x,y-m.r-18);}
  drawMobBar(m,x,y);
}
function drawMobBar(m,x,y){
  const near=dist(m.x,m.y,G.player.x,G.player.y)<900;
  if(m.isBoss||m.type==='goldgolem'||(near&&(m.hp<m.maxHp||m.aggro))){
    const w=m.isBoss?170:(m.type==='goldgolem'?110:56);
    ctx.fillStyle='rgba(5,8,16,0.8)';ctx.fillRect(x-w/2,y-m.r-24,w,9);
    ctx.fillStyle=m.isBoss?'#ff5c5c':'#ff9c42';ctx.fillRect(x-w/2+1,y-m.r-23,(w-2)*clamp(m.hp/m.maxHp,0,1),7);
    if(m.isBoss||m.type==='goldgolem'){
      ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.textAlign='center';
      ctx.fillText(MOBTYPES[m.type].name+' · '+Math.ceil(m.hp)+'/'+m.maxHp,x,y-m.r-30);
    }
  }
}
function drawPlayer(){
  const p=G.player;if(p.dead)return;
  const x=w2sx(p.x),y=w2sy(p.y);
  // тень (лунная гравитация — тень остаётся внизу)
  ctx.fillStyle='rgba(0,0,0,0.38)';ell(x,y+16-p.z*0.15,17-p.z*0.06,7);ctx.fill();
  if(G.drone&&p.equipped.drone){
    const dx=w2sx(G.drone.x),dy=w2sy(G.drone.y)-46-Math.sin(G.drone.t*3)*4;
    ctx.fillStyle='rgba(0,0,0,0.25)';ell(dx,dy+52,12,5);ctx.fill();
    ctx.fillStyle='#c7d2e4';ctx.beginPath();ctx.arc(dx,dy,10,0,7);ctx.fill();
    ctx.strokeStyle='#57c7ff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(dx,dy,14+Math.sin(G.time*9)*2,0,7);ctx.stroke();
    ctx.fillStyle='#4dff7a';ctx.beginPath();ctx.arc(dx,dy,3.5,0,7);ctx.fill();
  }
  ctx.save();
  ctx.translate(x,y-p.z);
  if(p.invisT>0)ctx.globalAlpha=0.38;
  ctx.rotate(p.angle);
  const t=G.time;
  // ноги в движении
  const step=p.moving?Math.sin(t*11)*5:0;
  ctx.fillStyle='#c8cfdb';ctx.fillRect(-13+step,-11,11,8);ctx.fillRect(-13-step,3,11,8);
  // накидка
  if(p.cloakOn){ctx.fillStyle='#6b5a44';ctx.beginPath();ctx.moveTo(-6,-15);ctx.lineTo(-24,-9);ctx.lineTo(-24,9);ctx.lineTo(-6,15);ctx.closePath();ctx.fill();}
  // рюкзак
  ctx.fillStyle='#e07f13';ctx.fillRect(-19,-10,9,20);
  // торс
  ctx.fillStyle=p.exo?'#b8c4d8':'#eef2f8';ctx.beginPath();ctx.ellipse(0,0,17,14,0,0,7);ctx.fill();
  ctx.fillStyle='#e07f13';ctx.fillRect(-4,-13,13,5);ctx.fillRect(-4,8,13,5);
  if(p.exo){ctx.fillStyle='#ffd24d';ctx.fillRect(6,-13,5,26);ctx.fillRect(-8,-3,6,6);}
  // рука с оружием (вперёд)
  ctx.fillStyle='#dfe6f2';ctx.fillRect(8,-12,12,6);ctx.fillRect(8,6,12,6);
  const w=p.weapon;
  if(w==='katana'){
    ctx.strokeStyle='#8ef';ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(18,-9);ctx.lineTo(38,-13);ctx.stroke();
  }else if(w==='gravgun'){
    ctx.fillStyle='#5a3a7a';ctx.fillRect(12,-8,26,16);ctx.fillStyle='#b07bff';ctx.beginPath();ctx.arc(34,0,6,0,7);ctx.fill();
  }else if(w==='revolver'){
    ctx.fillStyle='#8a93a5';ctx.fillRect(14,-5,20,10);ctx.fillStyle='#ffd24d';ctx.fillRect(30,-3,5,6);
  }else if(w==='acoustic'){
    ctx.fillStyle='#31517a';ctx.beginPath();ctx.arc(20,0,9,0,7);ctx.fill();ctx.fillStyle='#57c7ff';ctx.beginPath();ctx.arc(20,0,4,0,7);ctx.fill();
  }else if(w==='holo'){
    ctx.fillStyle='#31517a';ctx.fillRect(13,-6,14,12);ctx.fillStyle='#9df';ctx.beginPath();ctx.arc(20,0,4,0,7);ctx.fill();
  }else{
    ctx.fillStyle='#9aa5b8';ctx.fillRect(14,-4,17,8);
    if(p.muzzleT>0){ctx.fillStyle='#ffe27a';ctx.beginPath();ctx.moveTo(31,0);ctx.lineTo(43,-5);ctx.lineTo(43,5);ctx.closePath();ctx.fill();}
  }
  if(w==='revolver'&&p.muzzleT>0){ctx.fillStyle='#ffe27a';ctx.beginPath();ctx.moveTo(35,0);ctx.lineTo(48,-6);ctx.lineTo(48,6);ctx.closePath();ctx.fill();}
  // шлем
  ctx.fillStyle='#f2f6fc';ctx.beginPath();ctx.arc(9,0,12,0,7);ctx.fill();
  ctx.fillStyle='#123a5c';ctx.beginPath();ctx.arc(14,0,8.5,-1.15,1.15);ctx.lineTo(14,0);ctx.closePath();ctx.fill();
  ctx.fillStyle='rgba(180,230,255,0.8)';ctx.beginPath();ctx.arc(15,-3,2.6,0,7);ctx.fill();
  ctx.restore();
  if(p.invisT>0){ctx.strokeStyle='rgba(157,223,255,0.7)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y-p.z,27+Math.sin(t*6)*3,0,7);ctx.stroke();}
}
function drawLighting(){
  const p=G.player;
  const nf=nightFactor();
  const dark=clamp(nf*0.72+(p.underwater?0.3:0),0,0.9);
  if(dark>0.02){
    ctx.fillStyle='rgba(3,6,24,'+dark+')';ctx.fillRect(0,0,VW,VH);
    ctx.save();ctx.globalCompositeOperation='lighter';
    const px=w2sx(p.x),py=w2sy(p.y)-p.z;
    // общий свет шлема
    let g=ctx.createRadialGradient(px,py,10,px,py,190);
    g.addColorStop(0,'rgba(255,240,200,0.20)');g.addColorStop(1,'rgba(255,240,200,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(px,py,190,0,7);ctx.fill();
    // фонарь-конус
    const tier=suitTier(p.suit);
    if(p.flashlight&&p.energy>0&&!p.dead){
      let R=380,alpha=0.30;
      if(tier===2&&Math.random()<0.14){R*=0.35;alpha*=0.3;}
      if(tier===3){R*=0.3;alpha*=0.25;}
      ctx.fillStyle='rgba(255,232,170,'+alpha+')';
      ctx.beginPath();ctx.moveTo(px,py);
      ctx.arc(px,py,R,p.angle-0.46,p.angle+0.46);ctx.closePath();ctx.fill();
    }
    // лампы базы
    for(const b of G.buildings){
      const d=BUILD_MAP[b.type];if(!d||!d.light||!b.active)continue;
      const x=w2sx(b.x),y=w2sy(b.y);if(x<-400||x>VW+400||y<-400||y>VH+400)continue;
      const gg=ctx.createRadialGradient(x,y,4,x,y,d.light);
      gg.addColorStop(0,'rgba(255,226,140,0.34)');gg.addColorStop(1,'rgba(255,226,140,0)');
      ctx.fillStyle=gg;ctx.beginPath();ctx.arc(x,y,d.light,0,7);ctx.fill();
    }
    // прожекторы — конусы
    for(const b of G.buildings){
      if(b.type!=='flood'||!b.active)continue;
      const x=w2sx(b.x),y=w2sy(b.y);const a=(b.uid*1.7)%(Math.PI*2);
      ctx.fillStyle='rgba(255,240,190,0.16)';
      ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,340,a-0.32,a+0.32);ctx.closePath();ctx.fill();
    }
    // обелиски, портал, передатчик
    const lightAt=(wx,wy,r,c)=>{const x=w2sx(wx),y=w2sy(wy);if(x<-r||x>VW+r||y<-r||y>VH+r)return;const gg=ctx.createRadialGradient(x,y,4,x,y,r);gg.addColorStop(0,c);gg.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=gg;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();};
    if(G.obelisk.red)lightAt(1020,1240,210,'rgba(255,92,92,0.30)');
    if(G.obelisk.blue)lightAt(3450,2150,220,'rgba(87,199,255,0.32)');
    if(G.obelisk.green)lightAt(3050,640,210,'rgba(109,255,122,0.28)');
    if(G.portal)lightAt(G.portal.x,G.portal.y,200,'rgba(176,123,255,0.35)');
    if(G.transmitter.built)lightAt(G.transmitter.x,G.transmitter.y,160,'rgba(77,255,122,0.16)');
    // светящиеся кристаллы в темноте
    if(nf>0.3){
      let cnt=0;
      for(const n of G.nodes){
        if(cnt>26)break;
        if(n.type!=='crystal'&&n.type!=='thermal')continue;
        if(Math.abs(n.x-p.x)>750||Math.abs(n.y-p.y)>750)continue;
        lightAt(n.x,n.y,52,n.type==='crystal'?'rgba(87,199,255,0.16)':'rgba(255,156,66,0.16)');cnt++;
      }
    }
    ctx.restore();
  }
  // трещины на визоре по степени пробития скафандра
  const tier=suitTier(p.suit);
  if(tier>=1&&G.started){
    ctx.strokeStyle=tier===2?'rgba(255,255,255,0.55)':'rgba(255,255,255,0.32)';ctx.lineWidth=1.4;
    const lines=[[0.06,0],[0.12,0.1],[0.2,0.04],[0.05,0.18],[0.3,0.16]];
    for(let i=0;i<lines.length+(tier===2?3:0);i++){
      const sx0=VW*(0.03+hash2(i,1)*0.2),sy0=VH*(0.02+hash2(1,i)*0.16);
      ctx.beginPath();ctx.moveTo(sx0,sy0);
      ctx.lineTo(sx0+30+hash2(i,5)*60,sy0+16+hash2(5,i)*40);
      ctx.lineTo(sx0+50+hash2(i,9)*90,sy0+42+hash2(9,i)*60);ctx.stroke();
    }
  }
  if(p.cold&&G.started){
    ctx.fillStyle='rgba(220,245,255,0.13)';
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(VW*0.22,0);ctx.lineTo(0,VH*0.2);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(VW,0);ctx.lineTo(VW*0.78,0);ctx.lineTo(VW,VH*0.2);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(0,VH);ctx.lineTo(VW*0.22,VH);ctx.lineTo(0,VH*0.8);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(VW,VH);ctx.lineTo(VW*0.78,VH);ctx.lineTo(VW,VH*0.8);ctx.closePath();ctx.fill();
  }
  // красная рамка при низком ХП / разгерметизации, зелёная при радиации
  if(G.started&&!p.dead){
    if(p.suit<=0||p.hp<p.maxHp*0.22){
      ctx.strokeStyle='rgba(255,40,40,'+(0.45+Math.sin(G.time*6)*0.25)+')';ctx.lineWidth=10;ctx.strokeRect(5,5,VW-10,VH-10);
    }else if(p.rad>35){
      ctx.strokeStyle='rgba(90,255,90,0.4)';ctx.lineWidth=8;ctx.strokeRect(4,4,VW-8,VH-8);
    }
  }
  // прицел
  if(G.started&&!G.paused&&!p.dead&&!buildSel&&!anyPanelOpen()){
    const mx=mouse.sx,my=mouse.sy;
    ctx.strokeStyle='#57c7ff';ctx.lineWidth=1.8;
    ctx.beginPath();ctx.arc(mx,my,11,0,7);ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx-17,my);ctx.lineTo(mx-6,my);ctx.moveTo(mx+6,my);ctx.lineTo(mx+17,my);
    ctx.moveTo(mx,my-17);ctx.lineTo(mx,my-6);ctx.moveTo(mx,my+6);ctx.lineTo(mx,my+17);ctx.stroke();
    ctx.fillStyle='#57c7ff';ctx.beginPath();ctx.arc(mx,my,1.8,0,7);ctx.fill();
  }
}
function drawWorld(){
  ctx.setTransform(DPR,0,0,DPR,0,0);
  let shx=0,shy=0;
  if(G&&G.shake>0){shx=rnd(-G.shake,G.shake);shy=rnd(-G.shake,G.shake);}
  ctx.save();ctx.translate(shx,shy);
  ctx.fillStyle='#05070d';ctx.fillRect(-30,-30,VW+60,VH+60);
  if(!G){ctx.restore();return;}
  drawGround();
  if(G.herm.inside){
    ctx.strokeStyle='rgba(87,199,255,0.25)';ctx.lineWidth=3;
    for(const k of (G.hermCells||[])){const [gx,gy]=k.split(',').map(Number);ctx.strokeRect(w2sx(gx*40+20)-19,w2sy(gy*40+20)-19,38,38);}
  }
  drawDecor();
  drawNodes();
  drawMisc();
  drawObelisk('red',1020,1240,G.obelisk.red,'#ff5c5c');
  drawObelisk('blue',3450,2150,G.obelisk.blue,'#57c7ff');
  drawObelisk('green',3050,640,G.obelisk.green,'#6dff7a');
  // босс спит в кристалле до пробуждения
  drawTransmitter();
  drawBuildings();
  drawPlacementPreview();
  // сущности по глубине
  const ents=[];
  for(const m of G.mobs)if(m.hp>0)ents.push({y:m.y,f:()=>drawMob(m)});
  ents.push({y:G.player.y,f:()=>drawPlayer()});
  ents.sort((a,b)=>a.y-b.y);
  for(const e of ents)e.f();
  // метеориты в полёте
  if(G.meteors)for(const mt of G.meteors){
    const x=lerp(mt.sx,mt.tx,mt.t),y=lerp(mt.sy,mt.ty,mt.t*mt.t);
    ctx.fillStyle='#ff9c42';ctx.beginPath();ctx.arc(w2sx(x),w2sy(y),9,0,7);ctx.fill();
    ctx.fillStyle='rgba(255,156,66,0.5)';ctx.beginPath();ctx.moveTo(w2sx(x),w2sy(y));
    ctx.lineTo(w2sx(x)+30,w2sy(y)-44);ctx.lineTo(w2sx(x)+44,w2sy(y)-30);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(255,92,92,0.7)';ctx.setLineDash([7,6]);ctx.beginPath();ctx.arc(w2sx(mt.tx),w2sy(mt.ty),28,0,7);ctx.stroke();ctx.setLineDash([]);
  }
  // снаряды
  for(const pr of G.projs){
    const x=w2sx(pr.x),y=w2sy(pr.y);
    if(pr.type==='gravgun'){
      const g=ctx.createRadialGradient(x,y,1,x,y,17);g.addColorStop(0,'rgba(255,255,255,0.95)');g.addColorStop(0.4,'rgba(176,123,255,0.8)');g.addColorStop(1,'rgba(176,123,255,0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,17,0,7);ctx.fill();
    }else{
      ctx.strokeStyle=pr.type==='revolver'?'#ffd24d':'#ffe27a';ctx.lineWidth=pr.type==='revolver'?4:2.5;
      ctx.beginPath();ctx.moveTo(x-pr.vx*0.022,y-pr.vy*0.022);ctx.lineTo(x,y);ctx.stroke();
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,pr.type==='revolver'?3.4:2.2,0,7);ctx.fill();
    }
  }
  // дроп
  for(const d of G.drops){
    if(d.t>30&&Math.sin(G.time*14)>0)continue;
    const x=w2sx(d.x),y=w2sy(d.y)+Math.sin(d.bob)*3;
    ctx.fillStyle='rgba(0,0,0,0.3)';ell(x,y+9,10,4);ctx.fill();
    ctx.fillStyle='#101826';ctx.beginPath();ctx.arc(x,y,13,0,7);ctx.fill();
    ctx.strokeStyle='rgba(255,210,77,0.8)';ctx.lineWidth=1.5;ctx.stroke();
    ctx.font='16px sans-serif';ctx.textAlign='center';ctx.fillText(getDef(d.id).icon,x,y+6);
  }
  // частицы
  for(const pt of G.parts){
    ctx.globalAlpha=clamp(1-pt.t/pt.life,0,1);ctx.fillStyle=pt.color;
    ctx.beginPath();ctx.arc(w2sx(pt.x),w2sy(pt.y),pt.size,0,7);ctx.fill();
  }
  ctx.globalAlpha=1;
  // всплывающий текст
  ctx.font='bold 14px sans-serif';ctx.textAlign='center';
  for(const f of G.floats){
    ctx.globalAlpha=clamp(1-f.t/1.4,0,1);
    ctx.strokeStyle='rgba(0,0,0,0.8)';ctx.lineWidth=3;ctx.strokeText(f.text,w2sx(f.x),w2sy(f.y));
    ctx.fillStyle=f.color;ctx.fillText(f.text,w2sx(f.x),w2sy(f.y));
  }
  ctx.globalAlpha=1;
  ctx.restore();
  drawLighting();
  // шум приманки — кольца
  if(G.noisePoint){
    const x=w2sx(G.noisePoint.x),y=w2sy(G.noisePoint.y);
    ctx.strokeStyle=G.noisePoint.kind==='flare'?'rgba(255,210,77,0.8)':'rgba(87,200,255,0.7)';
    for(let i=0;i<3;i++){const r=20+((G.time*70+i*36)%120);ctx.globalAlpha=clamp(1-r/140,0,1)*0.8;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.stroke();}
    ctx.globalAlpha=1;
  }
}

/* ---------- HUD и миникарта ---------- */
let lastPrompt='__';
function updatePrompt(){
  const promptEl=$('prompt'),chanEl=$('channelBar');
  if(!G.started||G.paused||G.player.dead||anyPanelOpen()){promptEl.classList.add('hidden');chanEl.classList.add('hidden');lastPrompt='';return;}
  if(G.channel){
    promptEl.classList.add('hidden');chanEl.classList.remove('hidden');
    const ch=G.channel;
    $('channelFill').style.width=clamp(ch.t/ch.total*100,0,100)+'%';
    $('channelText').textContent=(ch.label||'Действие')+' '+Math.ceil(ch.total-ch.t)+'с';
    return;
  }
  chanEl.classList.add('hidden');
  let html='';
  if(buildSel)html='<b>ЛКМ</b> поставить · <b>R</b> повернуть · <b>ПКМ</b> отмена';
  else if(demolishMode)html='<b>ЛКМ</b> демонтировать постройку · <b>B</b> выход';
  else if(G.currentInteract)html='<b>E</b> '+G.currentInteract.label;
  if(html!==lastPrompt){
    lastPrompt=html;
    if(html){promptEl.innerHTML=html;promptEl.classList.remove('hidden');}
    else promptEl.classList.add('hidden');
  }
}
function setBar(id,textId,val,max,txt){
  $(id).style.width=clamp(val/max*100,0,100)+'%';
  if(textId)$(textId).textContent=txt;
}
function updateHUD(dtRaw){
  updatePrompt();
  if(G.hudT===undefined)G.hudT=0;G.hudT+=dtRaw;if(G.hudT<0.12)return;G.hudT=0;
  const p=G.player;
  setBar('bHp','tHp',p.hp,p.maxHp,Math.ceil(p.hp)+' / '+p.maxHp);
  setBar('bSuit','tSuit',p.suit,p.maxSuit,Math.ceil(p.suit)+' ('+Math.round(p.suit/p.maxSuit*100)+'%)');
  setBar('bO2','tO2',p.o2,p.maxO2,Math.ceil(p.o2));
  setBar('bFood','tFood',p.food,p.maxFood,Math.ceil(p.food));
  setBar('bWater','tWater',p.water,p.maxWater,Math.ceil(p.water));
  setBar('bEn','tEn',p.energy,p.maxEnergy,Math.ceil(p.energy));
  setBar('bRad','tRad',p.rad,100,p.rad>1?Math.ceil(p.rad)+'%':'0%');
  const tier=suitTier(p.suit);
  let st='';
  if(tier===3)st='🚨 РАЗГЕРМЕТИЗАЦИЯ: −50 ХП/сек! Нано-паста [H] — 5 сек на спасение!';
  else if(tier===2)st='🛡️ Скафандр: 2-я степень — O₂ ×3, замедление 20%, помехи рации, свет мигает';
  else if(tier===1)st='🛡️ Скафандр: 1-я степень — O₂ ×2, замедление 5%, трещины на визоре';
  else st='🛡️ Скафандр цел';
  if(G.herm.inside)st+=' · 🔒 Гермозона '+(G.herm.hasO2?(G.herm.hasFilter?'· O₂+фильтр ':'· O₂ (нет фильтра CO₂!) '):'· НЕТ ГЕНЕРАТОРА O₂! ')+'('+G.herm.cells*12+' м³)';
  if(p.cold)st+=' · 🥶 Холодно!';
  if(p.underwater)st+=' · 🌊 Под водой!';
  else if(inWater(p.x,p.y))st+=' · 🏊 В воде';
  if(p.cloakOn)st+=' · 🦺 Накидка −90% рад.';
  if(p.invisT>0)st+=' · 👻 Невидимость '+Math.ceil(p.invisT)+'с';
  $('suitState').textContent=st;
  const activeCons=G.buildings.filter(b=>{const d=BUILD_MAP[b.type];return d&&d.e>0&&b.active;}).length;
  let net='⚡ Сеть: +'+Math.round(G.baseE.gen)+' / −'+Math.round(G.baseE.demand)+' эл/сек · 🔋 '+Math.floor(G.baseE.stored)+' / '+G.baseE.cap+'<br>Работает потребителей: '+activeCons+(G.baseE.empT>0?' · 🧲 ЭМП '+Math.ceil(G.baseE.empT)+'с!':'')+(G.baseE.overloaded?' · ⚠️ Щиток перегружен (>10)':'');
  $('netInfo').innerHTML=net;
  $('questTitle').textContent='📜 '+(G.endless?'Бесконечный режим':'Задача: '+questTitle());
  $('questText').textContent=questTitle();
  $('questSub').textContent=questSub();
  $('dayLabel').textContent='День '+G.day;
  const h=hourOfDay(),hh=Math.floor(h),mmm=Math.floor((h-hh)*60);
  $('clockLabel').textContent=(isNight()?'🌙 ':'☀️ ')+String(hh).padStart(2,'0')+':'+String(mmm).padStart(2,'0');
  $('eventLabel').textContent=G.event&&G.event.name?G.event.name:(G.baseE.empT>0?'🧲 ЭМП':'');
  $('zoneLabel').textContent=zoneOf(p.x,p.y).name+(inCrater(p.x,p.y)?' ☢️':'');
  const w=WEAPONS[p.weapon],ammo=getAmmo(p.weapon);
  $('weaponName').textContent=w.name;
  let wi='';
  if(ammo.reload>0)wi='🔄 Перезарядка '+ammo.reload.toFixed(1)+'с';
  else if(w.mag<900)wi='Магазин: '+ammo.mag+'/'+w.mag+' · '+w.ecost+' эл/выстр · [R] перезарядка';
  else if(w.melee)wi='Ближний бой: '+w.dmg+' урона · '+w.ecost+' эл';
  else if(w.stun)wi='Оглушение 10 сек вокруг · '+w.ecost+' эл · КД '+Math.max(0,p.weaponCd||0).toFixed(0)+'с';
  else if(w.invis)wi='Невидимость 5 сек · '+w.ecost+' эл · КД '+Math.max(0,p.weaponCd||0).toFixed(0)+'с';
  else wi='Бесконечный магазин · '+w.ecost+' эл/выстр';
  $('weaponInfo').textContent=wi;
  $('noiseInfo').textContent=p.invisT>0?'👻 Невидимы для мобов':(p.noise>0.65?'🔊 Громко! Радиус обнаружения мобов +50%':p.noise>0.3?'👂 Обычный шум':'🤫 Тихо');
  const vg=$('vignette');
  vg.classList.toggle('danger',p.suit<=0||p.hp<p.maxHp*0.22);
  vg.classList.toggle('rad',p.rad>45&&p.suit>0);
  if(invDirty){
    renderHotbar();
    if(panelOpen('invPanel'))renderInv();
    invDirty=false;
  }
}
function drawMinimap(){
  const W=mm.width,H=mm.height,sx=W/WORLD.w,sy=H/WORLD.h;
  mmx.clearRect(0,0,W,H);
  mmx.fillStyle='#7e828b';mmx.fillRect(0,0,W,H);
  for(const z of ZONES){mmx.fillStyle=z.color;mmx.beginPath();mmx.ellipse(z.cx*sx,z.cy*sy,z.rx*sx,z.ry*sy,0,0,7);mmx.fill();}
  mmx.fillStyle='#12456e';mmx.beginPath();mmx.ellipse(3320*sx,2020*sy,920*0.84*sx,660*0.82*sy,0,0,7);mmx.fill();
  const p=G.player;
  const detector=p.equipped.detector&&hasItem('detector');
  if(detector||G.scanT>0){
    for(const n of G.nodes){
      if(n.amt<=0)continue;
      mmx.fillStyle=nodeColor(n.type);mmx.fillRect(n.x*sx-1,n.y*sy-1,2.4,2.4);
    }
  }
  // здания
  for(const b of G.buildings){
    mmx.fillStyle=b.type==='lander'?'#ffffff':(b.type==='solar'||b.type==='solar2'?'#ffd24d':(b.type.startsWith('batt')?'#4dff7a':'#9fc7ff'));
    mmx.fillRect(b.x*sx-1.5,b.y*sy-1.5,3,3);
  }
  // мобы при сканере / мониторе
  const showMobs=G.scanT>0||G.buildings.some(b=>b.type==='monitor'&&b.active);
  if(showMobs)for(const m of G.mobs){if(m.hp>0&&dist(m.x,m.y,p.x,p.y)<1600){mmx.fillStyle=m.isBoss?'#ff2b2b':'#ff7b6b';mmx.beginPath();mmx.arc(m.x*sx,m.y*sy,m.isBoss?4:2,0,7);mmx.fill();}}
  const marker=(x,y,emoji)=>{
    mmx.strokeStyle='rgba(255,210,77,'+(0.55+Math.sin(G.time*5)*0.35)+')';mmx.lineWidth=1.6;
    mmx.beginPath();mmx.arc(x*sx,y*sy,7+Math.sin(G.time*5)*2,0,7);mmx.stroke();
    mmx.font='10px sans-serif';mmx.textAlign='center';mmx.fillText(emoji,x*sx,y*sy-10);
  };
  const tgt=questTarget();if(tgt)marker(tgt.x,tgt.y,'🎯');
  marker(1020,1240,G.obelisk.red?'🔺':'🔴');marker(3450,2150,G.obelisk.blue?'🔷':'🔵');marker(3050,640,G.obelisk.green?'🟩':'🟢');
  if(!G.bossDefeated)marker(2650,1080,'☠️');
  marker(G.transmitter.x,G.transmitter.y,'📡');
  if(G.trader)marker(G.trader.x,G.trader.y,'🚀');
  if(G.portal)marker(G.portal.x,G.portal.y,'🌀');
  for(const a of (G.artifactSpots||[]))marker(a.x,a.y,'✨');
  if(nightFactor()>0.1){mmx.fillStyle='rgba(5,10,40,'+nightFactor()*0.35+')';mmx.fillRect(0,0,W,H);}
  // видимая область
  mmx.strokeStyle='rgba(87,199,255,0.8)';mmx.lineWidth=1.4;
  mmx.strokeRect((cam.x-VW/2)*sx,(cam.y-VH/2)*sy,VW*sx,VH*sy);
  // игрок стрелкой
  mmx.save();mmx.translate(p.x*sx,p.y*sy);mmx.rotate(p.angle);
  mmx.fillStyle='#ffd24d';mmx.beginPath();mmx.moveTo(7,0);mmx.lineTo(-5,-4);mmx.lineTo(-5,4);mmx.closePath();mmx.fill();
  mmx.restore();
}
/* ---------- Сохранение / загрузка ---------- */
function saveGame(silent){
  if(!G||!G.started)return false;
  try{
    const p=G.player;
    const data={v:1,day:G.day,cycleT:G.cycleT,time:G.time,simTime:G.simTime,endless:G.endless,winShown:G.winShown,
      questStage:G.questStage,questFlags:G.questFlags,stats:G.stats,journal:G.journal,
      player:{x:p.x,y:p.y,hp:p.hp,maxHp:p.maxHp,suit:p.suit,maxSuit:p.maxSuit,o2:p.o2,maxO2:p.maxO2,food:p.food,maxFood:p.maxFood,
        water:p.water,maxWater:p.water,energy:p.energy,maxEnergy:p.maxEnergy,rad:p.rad,inv:p.inv,equipped:p.equipped,weapon:p.weapon,
        weaponAmmo:p.weaponAmmo,flashlight:p.flashlight},
      buildings:G.buildings,obelisk:G.obelisk,bossDefeated:G.bossDefeated,transmitter:G.transmitter,
      artifactsFound:G.artifactsFound,artifactSpots:G.artifactSpots,portal:G.portal,trader:G.trader,event:G.event,
      baseStored:G.baseE.stored,nodes:G.nodes,chests:G.chests,diaries:G.diaries,craftQueue:G.craftQueue,corpseQueue:G.corpseQueue,
      timeSpeed:G.timeSpeed||1};
    storeSet('dsm_save_v1',JSON.stringify(data));
    const best=+(storeGet('dsm_best_day')||0);
    if(G.day>best)storeSet('dsm_best_day',G.day);
    if(!silent)toast('💾 Игра сохранена (день '+G.day+')','gold');
    return true;
  }catch(e){if(!silent)toast('Ошибка сохранения: '+e.message,'bad');return false;}
}
function hasSave(){try{return !!storeGet('dsm_save_v1');}catch(e){return false;}}
function loadGame(){
  try{
    const raw=storeGet('dsm_save_v1');if(!raw)return false;
    const data=JSON.parse(raw);
    const g=freshGame();
    g.day=data.day;g.cycleT=data.cycleT;g.time=data.time||0;g.simTime=data.simTime||0;
    g.endless=!!data.endless;g.winShown=!!data.winShown;g.timeSpeed=data.timeSpeed||1;
    g.questStage=data.questStage;g.questFlags=data.questFlags||{built:0,crafted:0,kills:0};
    g.stats=data.stats||g.stats;g.journal=data.journal||g.journal;
    g.player=Object.assign(newPlayer(),data.player);
    g.player.sneak=false;g.player.dead=false;g.player.z=0;g.player.vz=0;
    if(data.buildings&&data.buildings.length)g.buildings=data.buildings;
    g.buildings.forEach(b=>{if(!b.storage)b.storage={};if(!b.buffer)b.buffer={};if(b.built===undefined)b.built=1;});
    if(data.nodes&&data.nodes.length)g.nodes=data.nodes;
    if(data.chests)g.chests=data.chests;
    if(data.diaries)g.diaries=data.diaries;
    g.obelisk=data.obelisk||g.obelisk;g.bossDefeated=!!data.bossDefeated;
    g.transmitter=Object.assign(g.transmitter,data.transmitter||{});
    if(g.bossDefeated){g.mobs=g.mobs.filter(m=>!m.isBoss);g.boss=null;}
    else{g.boss=g.mobs.find(m=>m.isBoss)||null;if(g.boss)g.boss.dormant=true;}
    g.artifactsFound=data.artifactsFound||[];g.artifactSpots=data.artifactSpots||[];
    g.portal=data.portal||null;g.trader=data.trader&&data.trader.despawnDay>=g.day?data.trader:null;
    g.event=data.event||{kind:null,name:'',t:0};
    g.baseE.stored=data.baseStored!==undefined?data.baseStored:400;
    g.craftQueue=data.craftQueue||[];g.corpseQueue=data.corpseQueue||0;
    g.started=true;g.paused=false;g.over=false;
    G=g;ensureDyn();refreshEquip();
    if(G.player.equipped.drone)G.drone={x:G.player.x,y:G.player.y-60,t:0};
    return true;
  }catch(e){console.error(e);return false;}
}
function startNewGame(load){
  audio();
  if(load&&hasSave()){
    if(!loadGame()){G=freshGame();}
  }else{
    G=freshGame();
  }
  G.started=true;G.paused=false;G.over=false;
  if(!G.timeSpeed)G.timeSpeed=1;
  $('btnSpeed').textContent='⏩×'+G.timeSpeed;
  ['startScreen','pauseScreen','deathScreen','winScreen'].forEach(id=>$(id).classList.add('hidden'));
  ['invPanel','inspectPanel','journalPanel','tradePanel','buildPanel','helpPanel'].forEach(id=>$(id).classList.add('hidden'));
  $('hud').classList.remove('hidden');
  selectedBuilding=null;buildSel=null;demolishMode=false;invDirty=true;
  cam.x=G.player.x;cam.y=G.player.y;
  renderHotbar();renderInv();renderBuild();renderJournal();
  if(load){
    toast('💾 Загружено: день '+G.day+' · '+questTitle(),'gold');
  }else{
    banner('🌕 День 1. Выживите и постройте базу!',5000);
    log('🧑‍🚀 Вы очнулись у модуля «Горизонт-7». Скафандр цел, энергии 1500. Вокруг — разбитые корабли: металл и камень [E].','story');
    log('🎮 WASD — движение, мышь — прицел, ЛКМ — огонь, E — действие, Tab — крафт, B — строительство. Пробел — прыжок в низкой гравитации.','good');
    log('🔺 Красный обелиск на северо-востоке Поляны. Сундуки с припасами у кораблей. Ночью — рой тварей, держитесь гермозоны!','story');
    G.journal.push({title:'📍 День 1. Посадка',text:'Модуль «Горизонт-7» уцелел частично: генератор даёт +40 эл/сек. База «Артемида» разрушена не метеоритом — в обломках видны следы когтей размером с экскаватор.'});
  }
  updateQuest();
}
function respawnPlayer(){
  const p=G.player;
  const bed=G.buildings.find(b=>b.type==='bed'&&b.built>=1);
  const lander=G.buildings.find(b=>b.type==='lander');
  const home=bed||lander;
  if(home){p.x=home.x+50;p.y=home.y+home.h/2+40;}
  p.hp=p.maxHp*0.75;p.suit=p.maxSuit*0.6;p.o2=p.maxO2;p.food=p.maxFood*0.7;p.water=p.maxWater*0.7;
  p.energy=p.maxEnergy*0.7;p.rad=0;p.co2=0;p.stunT=0;p.healOverTime=null;p.airHurtT=0;p.z=0;p.vz=0;p.vx=0;p.vy=0;
  p.dead=false;G.over=false;G.paused=false;G.channel=null;
  for(const m of G.mobs){m.aggro=false;if(m.targetMode==='point')m.targetMode='player';}
  $('deathScreen').classList.add('hidden');
  cam.x=p.x;cam.y=p.y;
  toast('🚑 Спасательная капсула доставила вас '+(bed?'к кровати':'к модулю «Горизонт-7»')+'. Рюкзак сохранён.');
  log('Вы выжили, но потеряли время. Луна не прощает ошибок.','bad');
}
function updateStartUI(){
  const hs=hasSave();
  $('btnContinue').disabled=!hs;
  const best=+(storeGet('dsm_best_day')||0);
  $('bestInfo').textContent=best>0?('🏆 Рекорд выживания: '+best+' дней'+(best>=101?' — секретный крафт открыт! 🤖':'')):(hs?'💾 Найдено сохранение.':'');
}
/* ---------- Главный цикл ---------- */
function updateCamera(){
  const p=G.player;
  cam.x=WORLD.w>VW?clamp(p.x,VW/2,WORLD.w-VW/2):WORLD.w/2;
  cam.y=WORLD.h>VH?clamp(p.y,VH/2,WORLD.h-VH/2):WORLD.h/2;
}
let lastTs=performance.now(),mmAcc=1;
function frame(ts){
  requestAnimationFrame(frame);
  let dtRaw=(ts-lastTs)/1000;lastTs=ts;
  if(dtRaw>0.05)dtRaw=0.05;if(dtRaw<0)dtRaw=0;
  if(G&&G.scanT>0)G.scanT=Math.max(0,G.scanT-dtRaw);
  if(G&&G.started&&!G.paused&&!G.player.dead){
    const slow=(anyPanelOpen()||panelOpen('buildPanel'))?0.18:1;
    const dtW=dtRaw*slow,dtS=dtW*(G.timeSpeed||1);
    G.time+=dtW;G.simTime+=dtS;
    updateCamera();
    mouse.wx=cam.x+mouse.sx-VW/2;mouse.wy=cam.y+mouse.sy-VH/2;
    updatePlayer(dtW,dtS);
    mouse.wx=cam.x+mouse.sx-VW/2;mouse.wy=cam.y+mouse.sy-VH/2;
    playerShoot(dtW);
    updateProjectiles(dtW);
    updateMobs(dtW);
    updateChannels(dtW);
    updateDrops(dtW);
    updateEnergy(dtS);
    updateStations(dtS);
    updateDoors();
    computeHermetic(dtS);
    updateEvents(dtW,dtS);
    updateNodes(dtS);
    updateCrafts(dtS);
    updateDefense(dtW);
    updateFx(dtW);
    updateQuest();
    G.saveTimer=(G.saveTimer||0)+dtW;
    if(G.saveTimer>25){G.saveTimer=0;saveGame(true);}
  }else if(G&&G.started&&G.player.dead){
    updateFx(dtRaw);
  }else if(G&&!G.started){
    const t=ts/1000;
    cam.x=760+Math.cos(t*0.05)*280;cam.y=1500+Math.sin(t*0.037)*190;
    mouse.wx=cam.x+mouse.sx-VW/2;mouse.wy=cam.y+mouse.sy-VH/2;
  }
  drawWorld();
  if(G&&G.started){
    updateHUD(dtRaw);
    mmAcc+=dtRaw;if(mmAcc>0.2){mmAcc=0;drawMinimap();}
  }
}
/* ---------- Кнопки и старт ---------- */
let newArmAt=0;
$('btnNew').onclick=()=>{
  if(hasSave()&&Date.now()-newArmAt>3500){
    newArmAt=Date.now();
    const b=$('btnNew');const old=b.textContent;b.textContent='⚠️ Точно заново? Сотрёт сохранение!';
    setTimeout(()=>{if(Date.now()-newArmAt>3300)b.textContent=old;},3600);
    return;
  }
  startNewGame(false);
};
$('btnContinue').onclick=()=>startNewGame(true);
$('btnHelp').onclick=()=>{const h=$('helpPanel');h.style.zIndex='70';h.classList.toggle('hidden');SFX.ui();};
$('btnPause').onclick=()=>togglePause();
$('btnResume').onclick=()=>togglePause(false);
$('btnSave').onclick=()=>{saveGame(false);$('pauseStats').innerHTML=statsHTML();};
$('btnToMenu').onclick=()=>{saveGame(true);location.reload();};
$('btnWinMenu').onclick=()=>{saveGame(true);location.reload();};
$('btnRespawn').onclick=()=>respawnPlayer();
$('btnEndless').onclick=()=>{
  $('winScreen').classList.add('hidden');
  G.paused=false;G.endless=true;G.questStage=9;
  banner('🌕 Бесконечный режим: останьтесь на Луне. Цель — 101 день!',6000);
  log('🌕 Вы отказались от эвакуации и остались колонизировать Луну. Сложность растёт каждый день, торговцы прилетают каждые 5 дней, артефакты ждут в аномалиях.','story');
  G.journal.push({title:'🌕 Решение остаться',text:'Спасательный корабль улетел без вас. Луна стала вашим домом: стройте автономную базу, ищите 7 артефактов и держитесь до 101-го дня ради экзоскелета «Колосс».'});
  toast('🌕 Бесконечный режим включён! Сложность: +5% ХП мобов каждый день.','gold');
  saveGame(true);
};
$('btnSound').onclick=()=>{muted=!muted;$('btnSound').textContent=muted?'🔇':'🔊';};
function toggleHelp(){const h=$('helpPanel');h.style.zIndex='70';h.classList.toggle('hidden');SFX.ui();}
$('btnHelpHud').onclick=toggleHelp;
$('btnHelpPause').onclick=toggleHelp;
$('btnSpeed').onclick=()=>{
  const speeds=[1,2,4];const cur=G.timeSpeed||1;
  G.timeSpeed=speeds[(speeds.indexOf(cur)+1)%speeds.length]||1;
  $('btnSpeed').textContent='⏩×'+G.timeSpeed;
  toast('⏩ Ускорение времени ×'+G.timeSpeed+' (часы, голод, станции; движение не ускоряется)');
};
$('btnCraftTop').onclick=()=>togglePanel('invPanel',renderInv);
$('btnBuild').onclick=()=>togglePanel('buildPanel',renderBuild);
$('btnJournal').onclick=()=>togglePanel('journalPanel',renderJournal);
window.addEventListener('beforeunload',()=>saveGame(true));
$('demolishBtn').onclick=()=>{
  demolishMode=!demolishMode;
  $('demolishBtn').classList.toggle('on',demolishMode);
  if(demolishMode){buildSel=null;renderBuild();toast('🗑️ Кликните по постройке в мире, чтобы демонтировать');}
};
G=freshGame();
updateStartUI();
requestAnimationFrame(frame);
