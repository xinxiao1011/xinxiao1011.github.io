// 探针：围绕 (1.42, 2.10, 2.16) 批量出图（全场景可见），用于判断装配关系
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const OUT = path.join(ROOT, '_checks');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9325, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9325/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1800);

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(480);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); };

  // 默认方向归一化 (0.560,0.436,0.706)
  const C = [1.419, 2.10, 2.163];
  const D = [0.560, 0.436, 0.706];
  const list = [];
  for (const d of [0.55, 0.75, 1.0, 1.4]) {
    list.push([`s_${Math.round(d * 100)}`, [C[0] + D[0] * d, C[1] + D[1] * d + 0.05, C[2] + D[2] * d]]);
  }
  // 从 -x 前方（绕开工装11）
  list.push(['s_mx', [0.85, 2.16, 1.90]]);
  list.push(['s_mx2', [1.00, 2.20, 1.55]]);
  list.push(['s_pz', [1.95, 2.20, 1.45]]);
  for (const [nm, pos] of list) { await cam(pos, C, 38); await shot(nm); }
  console.log('done ' + list.map(x => x[0]).join(','));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
