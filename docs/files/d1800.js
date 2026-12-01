// 流程八：拉远全景（看清盒子、夹爪、台面/传送带三者的关系）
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
  await new Promise(r => server.listen(9317, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 950 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9317/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const seek = async (seg, local) => {
    const st = await pg.evaluate((sg, lc) => {
      const v = window.__twin, fa = v.flowAction;
      fa.reset(); fa.trigger();
      let g = 0;
      while (fa.active && g++ < 50000) {
        const s = fa.state();
        if (s.stage > 7) break;
        if (s.stage === 7 && (s.seg > sg || (s.seg === sg && s.local >= lc))) break;
        fa.update(0.02);
      }
      fa.active = false;
      const p = fa.box.position;
      return { seg: fa.seg, elapsed: +fa.elapsed.toFixed(2), box: [+p.x.toFixed(3), +p.y.toFixed(4), +p.z.toFixed(3)], held: fa.heldBox8 };
    }, seg, local);
    await wait(240);
    return st;
  };
  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      // 标签（CSS2D 引线）会挡住盒/爪，出图时全部隐藏
      v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; });
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(450);
  };
  const shot = async name => { await pg.screenshot({ path: path.join(out0, name + '.png') }); console.log('  ' + name); };
  const out0 = OUT;

  // ① 夹紧（固定台）
  let st = await seek(6, 0.99);
  console.log('① ' + JSON.stringify(st));
  await cam([1.66, 2.86, 1.42], [0.42, 2.06, 0.12], 36);
  await shot('_f8w_01_clamped');

  // ② 提起
  st = await seek(7, 0.99);
  console.log('② ' + JSON.stringify(st));
  await cam([1.70, 2.96, 1.46], [0.42, 2.14, 0.12], 36);
  await shot('_f8w_02_lifted');

  // ③ 搬运途中
  st = await seek(8, 0.55);
  console.log('③ ' + JSON.stringify(st));
  await cam([1.95, 2.92, 1.62], [0.72, 2.24, 0.44], 38);
  await shot('_f8w_03_carry');

  // ④ 落带（含传送带全景）
  st = await seek(10, 0.99);
  console.log('④ ' + JSON.stringify(st));
  await cam([1.90, 2.86, 1.66], [0.95, 2.05, 0.75], 38);
  await shot('_f8w_04_on_belt');

  // ⑤ 终态：盒子留在传送带上、夹爪已归位
  st = await seek(15, 0.999);
  console.log('⑤ ' + JSON.stringify(st));
  await cam([1.88, 2.92, 1.70], [0.93, 2.06, 0.74], 38);
  await shot('_f8w_05_done');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
