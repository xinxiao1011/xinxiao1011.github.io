// 触发取放动作并截图 + 记录盒子位置，验证动作正确性
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9180, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  const logs = [];
  pg.on('pageerror', e => logs.push('PAGEERR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') logs.push('CONSOLE ' + m.text()); });
  await pg.goto('http://127.0.0.1:9180/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  // 触发动作
  await pg.evaluate(() => { window.__twin.action.trigger(); });

  const samples = [];
  const times = [0, 0.5, 1.5, 2.0, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5, 9.5];
  for (const t of times) {
    if (t > 0) await new Promise(r => setTimeout(r, (t - times[times.indexOf(t) - 1]) * 1000));
    const s = await pg.evaluate(() => {
      const v = window.__twin;
      const a = v.action;
      const box = a.box;
      const bp = box.position;
      const g = a.gripPoint();
      return {
        t: +(a.t.toFixed(2)),
        seg: a.seg,
        active: a.active,
        held: a.held,
        box: [bp.x.toFixed(3), bp.y.toFixed(3), bp.z.toFixed(3)],
        grip: [g.x.toFixed(3), g.y.toFixed(3), g.z.toFixed(3)],
        boxVisible: box.visible,
      };
    });
    samples.push(`t=${s.t} seg=${s.seg} active=${s.active} held=${s.held} box=(${s.box}) grip=(${s.grip}) vis=${s.boxVisible}`);
    await pg.screenshot({ path: path.join(ROOT, '_checks/act_' + String(t).padStart(2,'0') + '.png') });
  }

  fs.writeFileSync(path.join(ROOT, '_checks/action_trace.txt'), samples.join('\n'));
  console.log(samples.join('\n'));
  console.log('=== ERRORS ===');
  console.log(logs.join('\n') || '(none)');
  await b.close(); server.close();
})();
