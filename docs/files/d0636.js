// 流程五：全流程（五段）验证 + 交付图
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
  await new Promise(r => server.listen(9253, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9253/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  const full = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, f = n => +n.toFixed(4);
    const run = () => {
      if (fa.active) fa.stop();
      fa.reset(); fa.trigger();
      let g = 0, seen = [];
      while (fa.active && g < 40000) { const st = fa.state(); if (seen[seen.length - 1] !== st.stage) seen.push(st.stage); fa.update(0.02); g++; }
      return { t: +fa.elapsed.toFixed(2), active: fa.active, stages: seen, press: +fa.bondPress.toFixed(2),
               heatY: +fa.heat.position.y.toFixed(4), vacHeld: fa.vacHeld, cycles: fa.cycleCount };
    };
    const a = run();
    v.scene.updateMatrixWorld(true);
    const hb = new T.Box3().setFromObject(fa.heatSink);
    const cb = new T.Box3().setFromObject(fa.chip);
    // 二次运行一致性
    const b2 = run();
    v.scene.updateMatrixWorld(true);
    const hb2 = new T.Box3().setFromObject(fa.heatSink);
    fa.reset();
    v.scene.updateMatrixWorld(true);
    const hb3 = new T.Box3().setFromObject(fa.heatSink);
    return {
      round1: a, round2: b2,
      seatY: [+hb.min.y.toFixed(4), +hb.max.y.toFixed(4)],
      seatY2: [+hb2.min.y.toFixed(4), +hb2.max.y.toFixed(4)],
      chipTop: [+cb.min.y.toFixed(4), +cb.max.y.toFixed(4)],
      resetHeatBB: { min: [hb3.min.x, hb3.min.y, hb3.min.z].map(f), max: [hb3.max.x, hb3.max.y, hb3.max.z].map(f) },
      glueScale: [+fa.glue.scale.x.toFixed(3), +fa.glue.scale.y.toFixed(3), +fa.glue.scale.z.toFixed(3)],
      vacHome: fa.vac.position.toArray().map(f),
    };
  });
  console.log('第一轮 ' + JSON.stringify(full.round1));
  console.log('第二轮 ' + JSON.stringify(full.round2));
  console.log('压紧后散热器 y=' + JSON.stringify(full.seatY) + '  第二轮 ' + JSON.stringify(full.seatY2));
  console.log('芯片+胶 y=' + JSON.stringify(full.chipTop) + '  胶scale=' + JSON.stringify(full.glueScale));
  console.log('复位后 工装10 bb=' + JSON.stringify(full.resetHeatBB) + ' 吸盘=' + JSON.stringify(full.vacHome));

  /* ---------- 交付图 ---------- */
  const jump = async (stage, seg, frac) => pg.evaluate((stage, seg, frac) => {
    const v = window.__twin, fa = v.flowAction;
    if (fa.active) fa.stop();
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 40000) {
      if (fa.stage === stage && fa.seg === seg && (fa.t / (fa.state().segDur || 1)) >= frac) break;
      fa.update(0.02); g++;
    }
    fa.active = false;
    return { seg: fa.seg, k: +fa.bondPress.toFixed(2), heatY: +fa.heat.position.y.toFixed(4),
             vac: fa.vacHeld, faceY: +fa.vacPoint().y.toFixed(4) };
  }, stage, seg, frac);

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
    ['_f5_01_pick.png',   4, 2, 0.55, [0.02, 2.28, 1.62], [-0.40, 1.92, 0.92], 30],
    ['_f5_02_above.png',  4, 5, 0.45, [1.28, 2.52, 0.62], [0.533, 2.06, -0.122], 26],
    ['_f5_03_touch.png',  4, 6, 0.35, [1.12, 2.34, 0.38], [0.533, 2.05, -0.122], 22],
    ['_f5_04_press.png',  4, 7, 0.55, [1.02, 2.26, 0.30], [0.533, 2.04, -0.122], 20],
    ['_f5_05_lift.png',   4, 8, 0.55, [1.20, 2.42, 0.48], [0.533, 2.04, -0.122], 24],
    ['_f5_06_back.png',   4, 11, 0.55, [0.02, 2.28, 1.62], [-0.40, 1.92, 0.92], 30],
    ['_f5_07_wide.png',   4, 13, 0.99, [2.30, 2.95, 1.55], [0.62, 2.02, 0.05], 30],
  ];
  for (const [n, st2, sg, fr, cp, ct, fv] of shots) {
    const s = await jump(st2, sg, fr);
    await setCam(cp, ct, fv);
    await wait(430);
    await pg.screenshot({ path: path.join(ROOT, '_checks/' + n) });
    console.log(n + ' ' + JSON.stringify(s));
  }
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
