/* 播放中抓帧（第 123 轮）：真实触发流程一，按段号抓「抬升 / 搬运 / 放件」的实时画面 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const PORT = 9431;
const OUT = path.join(__dirname, '_docs');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const server = http.createServer((q, s) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    fs.readFile(f, (e, d) => {
      if (e) { s.writeHead(404); return s.end('nf'); }
      s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      s.end(d);
    });
  });
  await new Promise(r => server.listen(PORT, r));

  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await browser.newPage();
  await pg.setViewport({ width: 1680, height: 940, deviceScaleFactor: 1.2 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const clip = await pg.evaluate(() => {
    const r = document.querySelector('.stage').getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
  });

  await pg.evaluate(() => window.__twin.flowAction.trigger());

  const want = [
    { seg: 5, tag: 'flow1_提升夹紧', label: '流程一·夹紧提升（刚离开盒子台）' },
    { seg: 6, tag: 'flow1_搬盒子', label: '流程一·搬运至传送带（空中转场）' },
    { seg: 11, tag: 'flow1_搬固定台', label: '流程一·搬运至固定台' },
  ];

  for (const w of want) {
    await pg.waitForFunction((seg) => {
      const a = window.__twin.flowAction;
      return !a.active || a.stage > 0 || (a.stage === 0 && a.seg >= seg);
    }, { timeout: 180000, polling: 100 }, w.seg);
    await new Promise(r => setTimeout(r, 120));
    await pg.screenshot({ path: path.join(OUT, w.tag + '.png'), clip });
    console.log('抓帧：' + w.label);
  }

  await browser.close();
  server.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
