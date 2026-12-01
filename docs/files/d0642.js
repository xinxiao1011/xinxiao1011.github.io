// 流程四收尾验证 + 交付图（气缸全貌 / 伸出顶件 / 件出槽 / 落带）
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
  await new Promise(r => server.listen(9272, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9272/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  const full = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, f = n => +n.toFixed(4);
    const run = () => { if (fa.active) fa.stop(); fa.reset(); fa.trigger(); let g = 0; while (fa.active && g < 30000) { fa.update(0.02); g++; } return { t: +fa.elapsed.toFixed(2), active: fa.active, h: fa.heat.position.toArray().map(f), ext: +fa.cylExt.toFixed(3) }; };
    const a = run();
    v.scene.updateMatrixWorld(true);
    const hb = new T.Box3().setFromObject(fa.heat);
    const seatY = [+hb.min.y.toFixed(4), +hb.max.y.toFixed(4)];
    fa.reset();
    v.scene.updateMatrixWorld(true);
    const hb2 = new T.Box3().setFromObject(fa.heatSink);
    return { round1: a, seatBB: seatY, resetHeat: fa.heat.position.toArray().map(f), extAfterReset: +fa.cylExt.toFixed(3),
      sinkBB: { min: [hb2.min.x, hb2.min.y, hb2.min.z].map(f), max: [hb2.max.x, hb2.max.y, hb2.max.z].map(f) } };
  });
  console.log('全流程1 ' + JSON.stringify(full.round1) + ' 落位bbY=' + JSON.stringify(full.seatBB));
  console.log('复位: heat=' + JSON.stringify(full.resetHeat) + ' ext=' + full.extAfterReset + ' 工装10 bb=' + JSON.stringify(full.sinkBB));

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
    ['_p4_01_idle.png',  3, 0.90, [1.62, 2.72, -1.02], [0.88, 2.02, -0.26], 32],
    ['_p4_02_push.png',  4, 0.55, [1.55, 2.60, -0.92], [0.88, 2.02, -0.24], 30],
    ['_p4_03_out.png',   4, 0.94, [1.48, 2.42, -0.62], [0.88, 2.02, -0.16], 28],
    ['_p4_04_drop.png',  5, 0.60, [1.42, 2.34, 0.34], [0.90, 2.02, -0.08], 28],
    ['_p4_05_ret.png',   6, 0.55, [1.55, 2.56, -0.88], [0.88, 2.02, -0.22], 30],
    ['_p4_06_front.png', 5, 0.60, [1.05, 2.30, 0.86], [0.90, 2.02, -0.06], 26],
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
