// 流程七关键帧截图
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
  await new Promise(r => server.listen(9309, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9309/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const seek = async (seg, local) => {
    const st = await pg.evaluate((sg, lc) => {
      const v = window.__twin, fa = v.flowAction;
      fa.reset(); fa.trigger();
      let g = 0;
      while (fa.active && g++ < 30000) {
        const s = fa.state();
        if (s.stage > 6) break;
        if (s.stage === 6 && (s.seg > sg || (s.seg === sg && s.local >= lc))) break;
        fa.update(0.02);
      }
      fa.active = false;
      const p = fa.lid.position;
      return { stage: fa.stage, seg: fa.seg, elapsed: +fa.elapsed.toFixed(2),
        lid: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)], held: fa.heldLid };
    }, seg, local);
    await wait(220);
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
    await wait(430);
  };
  const shot = async name => { await pg.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name); };

  // ① 吸盘吸住盖子（盖子台中间格上方）
  let st = await seek(6, 0.45);
  console.log('① ' + JSON.stringify(st));
  await cam([0.414 + 0.52, 2.08 + 0.40, -0.122 + 0.52], [0.414, 2.06, -0.122], 26);
  await shot('_f7_01_pick');
  await cam([0.414 + 0.30, 2.06 + 0.20, -0.122 + 0.30], [0.414, 2.06, -0.122], 20);
  await shot('_f7_01_pick_close');

  // ② 搬运途中
  st = await seek(8, 0.45);
  console.log('② ' + JSON.stringify(st));
  await cam([0.416 + 0.62, 2.34 + 0.46, 0.02 + 0.66], [0.416, 2.32, 0.020], 30);
  await shot('_f7_02_carry');

  // ③ 扣到盒口
  st = await seek(10, 0.35);
  console.log('③ ' + JSON.stringify(st));
  await cam([0.417 + 0.50, 2.10 + 0.40, 0.123 + 0.50], [0.417, 2.11, 0.123], 26);
  await shot('_f7_03_capped');
  await cam([0.417 + 0.30, 2.11 + 0.22, 0.123 + 0.30], [0.417, 2.11, 0.123], 19);
  await shot('_f7_03_capped_close');

  // ④ 抬离、盖子留在盒上
  st = await seek(11, 0.55);
  console.log('④ ' + JSON.stringify(st));
  await cam([0.417 + 0.52, 2.16 + 0.42, 0.123 + 0.52], [0.417, 2.13, 0.123], 26);
  await shot('_f7_04_released');

  // ⑤ 终态（俯视看盖子与盒子是否对正）
  st = await seek(15, 0.99);
  console.log('⑤ ' + JSON.stringify(st));
  await cam([0.417 + 0.001, 2.13 + 0.92, 0.124 + 0.001], [0.417, 2.13, 0.124], 24);
  await shot('_f7_05_top');
  await cam([0.417 + 0.46, 2.13 + 0.34, 0.123 + 0.46], [0.417, 2.13, 0.123], 24);
  await shot('_f7_05_done');

  // ⑥ HMI 面板（流程七运行中）
  await seek(9, 0.5);
  await pg.evaluate(() => {
    const v = window.__twin, c = v.hmiPanel.position.clone();
    v.camera.fov = 26; v.camera.updateProjectionMatrix();
    v.camera.position.set(2.30, 2.52, -2.03);
    v.controls.target.copy(c); v.controls.update();
    v.camera.lookAt(c); v.camera.updateMatrixWorld(true);
  });
  await wait(500);
  await shot('_f7_06_hmi');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
