// 第 85 轮：工装99 删除前后同机位对照图
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const TAG = process.argv[2] || 'a';
(async () => {
  await new Promise(r => server.listen(9355, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 780 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const warns = []; pg.on('console', m => { const t = m.text(); if (/缺失|移除|已剔除|warn/i.test(t)) warns.push(t); });
  await pg.goto('http://127.0.0.1:9355/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(3600);
  const cam = async (p, t, fov) => {
    await pg.evaluate(([p, t, fov]) => {
      const v = window.__twin;
      v.camera.fov = fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.position.set(p[0], p[1], p[2]);
      v.camera.lookAt(v.controls.target); v.controls.update();
    }, [p, t, fov]);
    await wait(760);
    const r = await pg.evaluate(() => {
      const c = window.__twin.camera;
      return [c.position.x, c.position.y, c.position.z].map(v => +v.toFixed(3)).join(',') + ' | fov ' + c.fov;
    });
    console.log('    CAMDBG', r);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${n}.png`) }); console.log('  ', n); };

  // 用户截图的机位：从 +Z 略偏 +X 平视那块板
  await cam([1.62, 2.42, 1.72], [1.27, 2.41, 2.18], 30);  await shot('plate');
  await cam([1.35, 2.55, 1.55], [1.24, 2.36, 2.18], 34);  await shot('plate2');
  await cam([1.50, 2.95, 1.45], [1.15, 2.25, 2.18], 40);  await shot('area');
  await cam([2.30, 3.05, 1.30], [1.03, 2.00, 2.16], 40);  await shot('wide');
  console.log('告警:', warns.length ? warns.join(' | ') : '无');
  console.log('pageerror:', errs.length ? errs.join('\n') : '无');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
