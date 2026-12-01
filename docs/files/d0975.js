// 第 107 轮：原样 STL 解剖出图
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = path.join(ROOT, '_checks');
const TAG = process.argv[2] || '_pit107';
(async () => {
  await new Promise(r => server.listen(9374, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9374/tools/qa/_scratch/round107/_pit107.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__done, { timeout: 180000 });
  console.log(JSON.stringify(await pg.evaluate(() => window.__bb)));
  const SUC = [-0.4425, 2.10, 0.871], GRP = [-0.2025, 2.10, 0.9155];
  const shots = [
    ['raw_cup_top',   'v', [0.001, 1, 0.001], SUC, 0.10, null],
    ['raw_cup_iso',   'v', [0.55, 0.72, 0.42], SUC, 0.11, null],
    ['raw_cup_front', 'v', [0.05, 0.30, 1],    SUC, 0.11, null],
    ['raw_grip_iso',  'v', [0.55, 0.72, 0.42], GRP, 0.11, null],
    ['raw_cup_cutZ',  'cutZ', [0.35, 0.22, 0.90], SUC, 0.115, 0.8710],
    ['raw_cup_cutZ2', 'cutZ', [0.20, 0.10, 0.98], SUC, 0.115, 0.8870],
    ['raw_cup_cutX',  'cutX', [0.98, 0.20, 0.20], SUC, 0.115, -0.4425],
    ['raw_grip_cutX', 'cutX', [0.98, 0.20, 0.20], GRP, 0.115, -0.2025],
  ];
  for (const [nm, kind, dir, tgt, half, v] of shots) {
    await pg.evaluate((k, d, t, h, vv) => {
      if (k === 'cutZ') return window.__cutZ(vv, d, t, h);
      if (k === 'cutX') return window.__cutX(vv, d, t, h);
      return window.__view(d, t, h, null);
    }, kind, dir, tgt, half, v);
    await wait(150);
    await pg.screenshot({ path: path.join(OUT, TAG + '_' + nm + '.png') });
    console.log('shot', nm);
  }
  if (errs.length) console.log('errs', errs);
  await b.close(); server.close();
})();
