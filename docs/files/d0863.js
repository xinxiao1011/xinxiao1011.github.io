// 拍线上页面（含 UI）全屏截图：node live_shot.js OUT.png [宽] [高]
const puppeteer = require('puppeteer-core');
const OUT = process.argv[2] || 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/live.png';
const W = parseInt(process.argv[3] || '1500'), H = parseInt(process.argv[4] || '940');
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: W, height: H });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const bad = [];
  pg.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await pg.goto('http://127.0.0.1:8137/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1200));
  await pg.screenshot({ path: OUT });
  console.log(JSON.stringify({ errs: errs.filter(e => !/favicon/.test(e)), bad }));
  await b.close();
})();
