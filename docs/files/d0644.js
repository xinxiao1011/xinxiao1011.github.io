// 三段流程：数值回归 + 关键节点截图
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  await new Promise(r => server.listen(9294, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9294/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(900);

  // ---- 1. 全流程快进 ----
  const full = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const f = n => +n.toFixed(4);
    const bb = o => { const b = new T.Box3().setFromObject(o); return `${f(b.min.y)}~${f(b.max.y)}`; };
    fa.trigger(); let g = 0; while (fa.active && g < 80000) { fa.update(0.02); g++; }
    fa.active = false;
    return {
      state: fa.state(), steps: g,
      valve: { pos: fa.valve.position.toArray().map(f), rot: f(fa.valve.rotation.y), held: fa.valveHeld, bb: bb(fa.valve) },
      glue: fa.glueSegs.map(s => ({ vis: s.visible, sx: f(s.scale.x) })),
      chipBB: bb(fa.chip), lidBB: bb(fa.lid), boxBB: bb(fa.box),
    };
  });
  console.log('全流程: ' + JSON.stringify(full.state));
  console.log('阀归位: ' + JSON.stringify(full.valve));
  console.log('胶线: ' + JSON.stringify(full.glue));
  console.log('落位: chip ' + full.chipBB + ' | lid ' + full.lidBB + ' | box ' + full.boxBB);

  // ---- 2. 复位 ----
  const rst = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    fa.reset();
    const b2 = new T.Box3().setFromObject(fa.valve);
    return { valvePos: fa.valve.position.toArray().map(n => +n.toFixed(4)), valveBB: [+b2.min.y.toFixed(4), +b2.max.y.toFixed(4)], glueVisible: fa.glueSegs.some(s => s.visible) };
  });
  console.log('复位: ' + JSON.stringify(rst));

  // ---- 3. 关键节点截图 ----
  const shots = [
    { name: '_f3_01_pick.png', stage: 2, seg: 3, cam: [[-1.52, 2.92, 2.02], [-0.63, 2.30, 0.86], 30], note: '吸起点胶阀' },
    { name: '_f3_02_carry.png', stage: 2, seg: 4, cam: [[-0.55, 2.95, 1.85], [0.10, 2.22, 0.10], 34], note: '搬运中' },
    { name: '_f3_03_glue.png', stage: 2, seg: 7, cam: [[0.66, 2.42, 0.62], [0.52, 2.05, -0.12], 28], note: '涂胶中' },
    { name: '_f3_04_glued.png', stage: 2, seg: 10, cam: [[0.66, 2.42, 0.62], [0.52, 2.05, -0.12], 28], note: '涂胶完成' },
    { name: '_f3_05_back.png', stage: 2, seg: 13, cam: [[-1.52, 2.92, 2.02], [-0.63, 2.30, 0.86], 30], note: '放回座孔' },
  ];
  for (const s of shots) {
    const ok = await pg.evaluate((st, sg, cam) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction, c = v.controls;
      fa.reset(); fa.trigger();
      if (c) { c.minDistance = 0.01; c.maxDistance = 200; c.enableDamping = false; }
      let g = 0;
      while (fa.active && g < 80000) {
        if (fa.stage === st && fa.seg === sg) break;
        fa.update(0.02); g++;
      }
      const okNow = fa.stage === st && fa.seg === sg;
      fa.active = false;                        // 冻结，让截图保持这一刻
      const p = cam[0], t = cam[1];
      v.camera.fov = cam[2]; v.camera.updateProjectionMatrix();
      v.camera.position.set(p[0], p[1], p[2]);
      c.target.set(t[0], t[1], t[2]); c.update();
      v.camera.lookAt(t[0], t[1], t[2]); v.camera.updateMatrixWorld(true);
      return { okNow, seg: fa.seg, stage: fa.stage, glue: fa.glueProgress };
    }, s.stage, s.seg, s.cam);
    await wait(420);
    await pg.screenshot({ path: ROOT + '/' + s.name });
    console.log(`${s.name} (${s.note}) reached=${ok.okNow} stage=${ok.stage} seg=${ok.seg} glue=${ok.glue}`);
  }

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
