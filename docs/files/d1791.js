// 夹持特写：流程四 seg13 时，爪头与散热器顶面的接触是「夹在两侧」还是「插进去」
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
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
  await new Promise(r => server.listen(9261, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9261/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const info = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 8000) {
      const s = fa.state();
      if (s.stage === 3 && s.seg === 13 && s.local > 0.5) break;
      fa.update(0.02);
    }
    fa.active = false;                      // 冻结，便于拍照
    const hp = fa.heat.position;
    return { x: +hp.x.toFixed(3), y: +hp.y.toFixed(3), z: +hp.z.toFixed(3) };
  });
  console.log('冻结在 ' + JSON.stringify(info));

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(450);
  };

  const x = info.x, y = info.y + 0.03, z = info.z;
  await cam([x + 0.36, y + 0.19, z + 0.30], [x, y, z], 20);
  await pg.screenshot({ path: path.join(ROOT, '_checks/_f6_grip_a.png') });
  await cam([x + 0.06, y + 0.10, z + 0.42], [x, y + 0.02, z], 18);
  await pg.screenshot({ path: path.join(ROOT, '_checks/_f6_grip_b.png') });
  await cam([x + 0.40, y + 0.44, z + 0.10], [x, y + 0.02, z], 18);
  await pg.screenshot({ path: path.join(ROOT, '_checks/_f6_grip_c.png') });

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
