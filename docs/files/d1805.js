// 台面01 新落点定妆照：正对加热台「三点面」(+X) / 用户截图同角度 / 俯视间隙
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
const OUT = path.join(ROOT, '_checks');

(async () => {
  await new Promise(r => server.listen(9291, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9291/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  // 快进到「松爪·放在台面01」
  const st = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg === 16 && s.local >= 0.8) break;
      fa.update(0.02);
    }
    fa.active = false;
    const hp = fa.heat.position;
    return { seg: fa.seg, elapsed: +fa.elapsed.toFixed(2), p: [+hp.x.toFixed(4), +hp.y.toFixed(4), +hp.z.toFixed(4)] };
  });
  console.log('冻结于', JSON.stringify(st));

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      c.fov = f; c.near = 0.02; c.far = 80; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]);
      v.controls.minDistance = 0.05;
      v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(420);
  };
  const shot = async n => { await pg.screenshot({ path: path.join(OUT, n + '.png') }); console.log('shot ' + n); };

  // 件中心 & 加热台中心
  const P = st.p;                       // (-0.24, 1.658, 0.352)
  const HC = [-0.52794, 1.793, 0.41249]; // 加热台中心

  // A. 平视正对三点面（件与箱面同高，件夹在中间）
  await cam([P[0] + 1.05, P[1] + 0.06, P[2] + 0.012], [-0.3843, P[1] + 0.045, 0.3523], 26);
  await shot('_f6x_A_front_face');

  // B. 用户截图 2 的角度：贴脸偏一点、略俯
  await cam([P[0] + 0.62, P[1] + 0.34, P[2] + 0.44], [-0.36, P[1] + 0.02, 0.3523], 30);
  await shot('_f6x_B_user_angle');

  // C. 正上方俯视（看件与箱体的水平间隙）
  await cam([P[0] + 0.001, P[1] + 0.90, P[2] + 0.001], [P[0], P[1], P[2]], 22);
  await shot('_f6x_C_top_gap');

  // D. 从 +Z 侧视（件的侧面轮廓 vs 箱体正面）
  await cam([P[0] + 0.02, P[1] + 0.24, P[2] + 0.70], [P[0] - 0.10, P[1] + 0.03, P[2]], 26);
  await shot('_f6x_D_side');

  // E. 全景（看整台设备的位置关系）
  await cam([1.35, 2.95, 1.55], [-0.35, 1.75, 0.30], 34);
  await shot('_f6x_E_wide');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
