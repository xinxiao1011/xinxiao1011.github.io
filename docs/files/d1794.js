// 流程六：场地核对近景（盖子台上的盒子 / 加热台 / 台面01）+ 夹爪各段外廓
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
  await new Promise(r => server.listen(9256, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9256/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  // 夹爪细部外廓
  const L = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = n => (n == null ? 'null' : +n.toFixed(4));
    fa.reset(); fa.setToolMounted(true); fa.setGrip(0);
    v.scene.updateMatrixWorld(true);
    const bb = o => new T.Box3().setFromObject(o);
    for (const n of ['补_夹爪_指-1', '补_夹爪_指1', '补_夹爪_爪头-1', '补_夹爪_爪头1', '补_夹爪_蓝色本体', '补_夹爪_导向块']) {
      const o = v.root.getObjectByName(n); if (!o) { out.push(n + ' 缺'); continue; }
      const b2 = bb(o);
      out.push(`${n}: x ${f(b2.min.x)}~${f(b2.max.x)}(w ${f(b2.max.x - b2.min.x)}) y ${f(b2.min.y)}~${f(b2.max.y)} z ${f(b2.min.z)}~${f(b2.max.z)}`);
    }
    const gp = fa.gripPoint();
    out.push(`gripPoint (${f(gp.x)}, ${f(gp.y)}, ${f(gp.z)})`);
    fa.setGrip(1); v.scene.updateMatrixWorld(true);
    out.push(`张开后 爪头-1 x ${f(bb(v.root.getObjectByName('补_夹爪_爪头-1')).max.x)} 爪头1 x ${f(bb(v.root.getObjectByName('补_夹爪_爪头1')).min.x)}`);
    fa.setToolMounted(false); fa.setGrip(0);
    return out;
  });
  L.forEach(l => console.log(l));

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

  // ① 盖子台上的盒子（对照用户图 5）
  await cam([0.86, 2.30, 0.55], [0.417, 2.06, 0.123], 26);
  await pg.screenshot({ path: path.join(ROOT, '_checks/_f6_box.png') });
  // ② 加热台（对照图 3）
  await cam([-0.10, 2.28, 0.86], [-0.528, 1.94, 0.412], 26);
  await pg.screenshot({ path: path.join(ROOT, '_checks/_f6_heat.png') });
  // ③ 台面01 与加热台的关系（对照图 4）
  await cam([-0.05, 2.55, 1.55], [-0.528, 1.72, 0.60], 30);
  await pg.screenshot({ path: path.join(ROOT, '_checks/_f6_table.png') });

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
