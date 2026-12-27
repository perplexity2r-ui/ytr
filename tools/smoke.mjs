import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({
  args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--disable-dev-shm-usage','--js-flags=--max-old-space-size=4096'],
  defaultViewport: { width: 900, height: 506 }, executablePath: await chromium.executablePath(), headless: 'shell', protocolTimeout: 120000,
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type()==='error') errors.push(m.text().slice(0,160)); });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game && window.__game.ready, { timeout: 200000, polling: 500 });
await new Promise(r=>setTimeout(r,2500));
await page.screenshot({ path: 'docs/start.png' });
await page.evaluate(() => document.querySelector('#start-btn').click());
await new Promise(r=>setTimeout(r,4000));
const st = await page.evaluate(() => ({ mode: window.__game.state.mode, started: window.__game.state.started, hp: window.__game.vitals.health, hour: +window.__game.sky.hour.toFixed(1) }));
console.log('state', JSON.stringify(st), 'errors', errors.length);
if (errors.length) console.log(errors.slice(0,5).join('\n'));
await browser.close().catch(()=>{});
