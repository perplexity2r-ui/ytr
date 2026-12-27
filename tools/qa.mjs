import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--disable-dev-shm-usage','--js-flags=--max-old-space-size=4096'],
  defaultViewport: { width: 320, height: 180 }, executablePath: await chromium.executablePath(), headless: 'shell', protocolTimeout: 60000, dumpio: false,
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push('[pageerror] ' + e.message));
page.on('console', m => { if (m.type()==='error') errors.push('[err] ' + m.text().slice(0,300)); });
page.on('error', e => console.log('PAGE CRASH', e.message));
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game && window.__game.ready, { timeout: 200000, polling: 500 });
console.log('ready');
await page.evaluate(() => { window.__game.api.setHour(10); document.querySelector('#start-btn').click(); window.__game.api.perfLow(); window.__game.api.noRender(true); });
await new Promise(r=>setTimeout(r,1000));
const ev = async (label, fn) => { try { const res = await page.evaluate(fn); console.log(label, JSON.stringify(res)); return res; } catch(e) { console.log(label, 'ERR', e.message.slice(0,120)); return null; } };
const sleep = (ms) => new Promise(r=>setTimeout(r,ms));
await ev('perf', () => [window.__game.api.perfLow(), window.__game.api.noRender(true)]);
await ev('items', () => { const g=window.__game; g.api.addItems([['stick',14],['stone',9],['fiber',12],['flint',2],['hide',4],['meat_raw',2]]); const r=g.api.craft('knife'); g.inventory.equip(g.inventory.findSlot('knife')); return [r, g.inventory.equippedId()]; });
// kill animal directly through damage path, then harvest
await ev('kill', () => { const g=window.__game; g.api.teleport(72, 40, 0); return g.api.killFront(400); });
await sleep(700);
await ev('carcass', () => { const g=window.__game; const t=g.api.nearest('carcass'); if (!t) return 'none'; g.api.teleport(t.x-1.2, t.z); g.api.face(t.x, t.z); return t; });
await sleep(600);
await ev('harvest', () => { const g=window.__game; const before=g.inventory.count('meat_raw'); g.api.interact(); return { before, after: g.inventory.count('meat_raw'), hide: g.inventory.count('hide'), carcassLeft: !!g.api.nearest('carcass') }; });
// campfire + cook + boil
await ev('fire', () => { const g=window.__game; const kit=g.api.craft('campfire_kit'); g.api.teleport(72, 34, 0.4); const p=g.api.place('campfire_kit'); const f=g.api.fire(); const burning=g.api.useFire(f); return { kit, p, burning, flint: g.inventory.count('flint') }; });
await sleep(500);
await ev('cook', () => { const g=window.__game; g.api.useFire(g.api.fire()); return { cooked: g.inventory.count('meat_cooked'), raw: g.inventory.count('meat_raw') }; });
await ev('weather+water', () => { const g=window.__game; let x=0; for (let i=-90;i<120;i++) if (g.terrain.heightAt(i,12)<0.5 && g.terrain.heightAt(i+4,12)>1.4) { x=i+2; break; } g.api.teleport(x,12); g.api.drink(); const skin=g.inventory.slots.find(s=>s.id==='waterskin'); return { x, state: skin.state }; });
await ev('boil', () => { const g=window.__game; g.vitals.thirst = 30; const f=g.structures.list.find(z=>z.kind==='fire'); g.api.useFire(f); const skin=g.inventory.slots.find(s=>s.id==='waterskin'); return { skin: skin.state, thirst: g.vitals.thirst.toFixed(0) }; });
// shelter + sleep
await ev('shelter', () => { const g=window.__game; g.api.addItems([['stick',12],['fiber',10],['hide',3]]); const kit=g.api.craft('shelter_kit'); g.api.teleport(74, 36, 0.2); const p=g.api.place('shelter_kit'); return { kit, p, kinds: g.structures.list.map(x=>x.kind) }; });
await ev('sleep', () => { const g=window.__game; g.api.setHour(21.2); g.api.sleep(); return g.state.mode; });
await sleep(4500);
await ev('wake', () => { const g=window.__game; return { mode: g.state.mode, hour: g.sky.hour.toFixed(2), day: g.sky.day, fatigue: g.vitals.fatigue.toFixed(1), fatigueOk: g.vitals.fatigue < 20 }; });
await ev('survive 15s', () => { window.__game && (window.__game.api.noRender(true)); return 'ok'; });
await sleep(12000);
await ev('alive?', () => { const g=window.__game; return { mode: g.state.mode, hp: g.vitals.health.toFixed(0), hour: g.sky.hour.toFixed(1) }; });
await ev('ui panel', () => { window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyC'})); return { panel: !document.getElementById('panel').classList.contains('hidden'), recipes: document.querySelectorAll('.recipe').length, tab: window.__game.state.tab }; });
await ev('close panel', () => { window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyC'})); return window.__game.state.mode; });
await ev('inventory panel', () => { window.dispatchEvent(new KeyboardEvent('keydown',{code:'Tab'})); return { slots: document.querySelectorAll('#inv-grid .slot').length, weight: document.getElementById('panel-weight').textContent }; });
console.log('ERRORS:', errors.slice(0,8).join('\n'));
await browser.close().catch(()=>{});
