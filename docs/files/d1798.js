// 流程八：抓取瞬间的两个正交近景（看清爪片在盒子外侧、不插进盒壁）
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
  await new Promise(r => server.listen(9318, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9318/index.html?v=' + Date.now(), { waitUntil: 'load' });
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
      // 把台面上的标签全部藏掉，免得挡视线
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      const p = fa.box.position;
      return { seg: fa.seg, box: [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)], held: fa.heldBox8, grip: +fa.toolGrip.toFixed(2) };
    }, seg, local);
    await wait(250);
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
    await wait(450);
  };
  const shot = async name => { await pg.screenshot({ path: path.join(OUT, name + '.png') }); console.log('  ' + name); };

  // 夹紧瞬间（爪 113.2）
  let st = await seek(6, 0.99);
  console.log('夹紧 ' + JSON.stringify(st));
  await cam([0.4165, 2.105, 1.05], [0.4165, 2.065, 0.1233], 24);
  await shot('_f8c_01_front');
  await cam([1.30, 2.105, 0.1233], [0.4165, 2.065, 0.1233], 24);
  await shot('_f8c_02_side');

  // 提起 60 mm 后
  st = await seek(7, 0.99);
  console.log('提起 ' + JSON.stringify(st));
  await cam([0.4165, 2.20, 1.05], [0.4165, 2.16, 0.1233], 24);
  await shot('_f8c_03_lifted_front');
  await cam([1.30, 2.20, 0.1233], [0.4165, 2.16, 0.1233], 24);
  await shot('_f8c_04_lifted_side');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
