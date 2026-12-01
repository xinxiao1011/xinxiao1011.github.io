// 新推料动作验证：轨迹 + 关键帧近景（正面 / 背面）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9271, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 880 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9271/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  // 轨迹：逐 0.05 s 记录 seg4~7 的件位 + 缸行程
  const tr = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction, f = n => +n.toFixed(4);
    if (fa.active) fa.stop();
    fa.reset(); fa.trigger();
    const rows = [];
    let g = 0, last = -1;
    while (fa.active && g < 20000) {
      if (fa.stage === 3 && fa.seg >= 4 && fa.seg <= 8) {
        const key = fa.seg + ':' + Math.round((fa.t / (fa.state().segDur || 1)) * 4);
        if (key !== last) {
          last = key;
          rows.push({ seg: fa.seg, t: +fa.t.toFixed(2), ext: +fa.cylExt.toFixed(3),
            p: fa.heat.position.toArray().map(f), head: fa.cylHead ? +fa.cylHead.position.z.toFixed(4) : null });
        }
      }
      fa.update(0.02); g++;
    }
    return { rows, state: fa.state() };
  });
  console.log('轨迹（seg / ext / 件底中心 / 推头中心z）:');
  tr.rows.forEach(r => console.log('  seg' + r.seg + ' t=' + r.t + ' ext=' + r.ext + ' p=' + JSON.stringify(r.p) + ' head=' + r.head));
  console.log('state=' + JSON.stringify(tr.state));

  // 关键帧截图
  const jump = async (seg, frac) => pg.evaluate((seg, frac) => {
    const v = window.__twin, fa = v.flowAction;
    if (fa.active) fa.stop();
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 20000) {
      if (fa.stage === 3 && fa.seg === seg && (fa.t / (fa.state().segDur || 1)) >= frac) break;
      fa.update(0.02); g++;
    }
    fa.active = false;
    return { seg: fa.seg, ext: +fa.cylExt.toFixed(3), p: fa.heat.position.toArray().map(n => +n.toFixed(3)) };
  }, seg, frac);

  const setCam = async (cp, ct, fv) => pg.evaluate((cp, ct, fv) => {
    const v = window.__twin, c = v.camera;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    c.fov = fv; c.updateProjectionMatrix(); c.position.set(cp[0], cp[1], cp[2]);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 300;
    v.controls.target.set(ct[0], ct[1], ct[2]); v.controls.update();
    c.lookAt(ct[0], ct[1], ct[2]); c.updateMatrixWorld(true);
  }, cp, ct, fv);

  const shots = [
    ['c72_a_front.png', 4, 0.55, [0.98, 2.30, 0.52], [0.907, 2.05, -0.20], 26],
    ['c72_b_front.png', 5, 0.55, [0.98, 2.30, 0.52], [0.907, 2.03, -0.10], 26],
    ['c72_c_front.png', 6, 0.55, [0.98, 2.30, 0.52], [0.907, 2.03, -0.10], 26],
    ['c72_d_back.png',  4, 0.55, [0.62, 2.26, -0.98], [0.907, 2.05, -0.28], 28],
    ['c72_e_back.png',  5, 0.55, [0.62, 2.26, -0.98], [0.907, 2.03, -0.16], 28],
    ['c72_f_side.png',  4, 0.55, [1.55, 2.12, -0.28], [0.907, 2.05, -0.24], 26],
  ];
  for (const [n, seg, frac, cp, ct, fv] of shots) {
    const st = await jump(seg, frac);
    await setCam(cp, ct, fv);
    await wait(430);
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + n) });
    console.log(n + ' ' + JSON.stringify(st));
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
