// 流程八关键帧截图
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
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9316, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9316/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const seek = async (seg, local, keepActive = false) => {
    const st = await pg.evaluate((sg, lc, keep) => {
      const v = window.__twin, fa = v.flowAction;
      fa.reset(); fa.trigger();
      let g = 0;
      while (fa.active && g++ < 50000) {
        const s = fa.state();
        if (s.stage > 7) break;
        if (s.stage === 7 && (s.seg > sg || (s.seg === sg && s.local >= lc))) break;
        fa.update(0.02);
      }
      if (!keep) fa.active = false;
      const p = fa.box.position, l = fa.lid.position;
      return {
        stage: fa.stage, seg: fa.seg, elapsed: +fa.elapsed.toFixed(2),
        box: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)],
        lid: [+l.x.toFixed(4), +l.y.toFixed(4), +l.z.toFixed(4)],
        held: fa.heldBox8, grip: +fa.toolGrip.toFixed(3)
      };
    }, seg, local, keepActive);
    await wait(240);
    return st;
  };
  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(420);
  };
  const shot = async name => { await pg.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name); };

  const FX = 0.4165, FZ = 0.1233, FY = 2.07;
  const BX = 0.961, BZ = 0.760, BY = 2.07;

  // ① 爪口套住盒体（爪开 129）
  let st = await seek(5, 0.95);
  console.log('① ' + JSON.stringify(st));
  await cam([FX + 0.58, FY + 0.42, FZ + 0.58], [FX, 2.055, FZ], 27);
  await shot('_f8_01_straddle');
  await cam([FX + 0.34, FY + 0.20, FZ + 0.34], [FX, 2.06, FZ], 21);
  await shot('_f8_01_straddle_close');

  // ② 夹紧（爪收拢到 113.2）
  st = await seek(6, 0.98);
  console.log('② ' + JSON.stringify(st));
  await cam([FX + 0.34, FY + 0.20, FZ + 0.34], [FX, 2.06, FZ], 21);
  await shot('_f8_02_clamp_close');

  // ③ 提起（盒子离台）
  st = await seek(7, 0.95);
  console.log('③ ' + JSON.stringify(st));
  await cam([FX + 0.60, FY + 0.55, FZ + 0.60], [FX, 2.16, FZ], 28);
  await shot('_f8_03_lifted');

  // ④ 搬运途中
  st = await seek(8, 0.50);
  console.log('④ ' + JSON.stringify(st));
  await cam([0.70, 2.72, 1.08], [0.70, 2.24, 0.44], 32);
  await shot('_f8_04_carry');

  // ⑤ 落到带面
  st = await seek(10, 0.99);
  console.log('⑤ ' + JSON.stringify(st));
  await cam([BX + 0.50, BY + 0.40, BZ + 0.52], [BX, 2.04, BZ], 27);
  await shot('_f8_05_seated');
  await cam([BX + 0.30, BY + 0.22, BZ + 0.32], [BX, 2.06, BZ], 20);
  await shot('_f8_05_seated_close');

  // ⑥ 松爪抬离
  st = await seek(12, 0.70);
  console.log('⑥ ' + JSON.stringify(st));
  await cam([BX + 0.54, BY + 0.44, BZ + 0.54], [BX, 2.08, BZ], 27);
  await shot('_f8_06_released');

  // ⑦ 终态
  st = await seek(15, 0.999);
  console.log('⑦ ' + JSON.stringify(st));
  await cam([BX + 0.48, BY + 0.36, BZ + 0.48], [BX, 2.06, BZ], 25);
  await shot('_f8_07_done');
  await cam([BX + 0.001, BY + 0.86, BZ + 0.001], [BX, 2.07, BZ], 22);
  await shot('_f8_07_top');

  // ⑧ HMI 面板（带顶部进度条）
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const c = v.hmiPanel.position.clone();
    v.camera.fov = 28; v.camera.updateProjectionMatrix();
    v.camera.position.set(c.x + 1.9, c.y + 0.85, c.z + 1.55);
    v.controls.target.copy(c); v.controls.update();
    v.camera.lookAt(c); v.camera.updateMatrixWorld(true);
  });
  await wait(500);
  await shot('_f8_08_hmi');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
