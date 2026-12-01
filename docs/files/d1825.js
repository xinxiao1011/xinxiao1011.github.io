/* shots120d.js —— 同一机位对比：阀在原位 / 阀被抬起，确认整组是否真的跟着走
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9609;
const OUT = path.join(ROOT, '_checks/_s120c');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let b = null;
  try {
    fs.mkdirSync(OUT, { recursive: true });
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s120d_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820, deviceScaleFactor: 1.4 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);
    await pg.evaluate(() => {
      const v = window.__twin;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      document.querySelectorAll('header.topbar, aside.panel, footer.footer, .docdrawer, .hud, .overlay, #card-info, .toolbar').forEach(e => e.style.display = 'none');
      if (v.onResize) { try { v.onResize(); } catch (e) { } }
    });
    const setPose = async (j, gr, on) => {
      await pg.evaluate((j, gr, on) => {
        const T = window.__THREE, v = window.__twin, fa = v.flowAction;
        const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, j[0]);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, j[1]);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, j[2]);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - j[1] - j[2]);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, j[0]);
        if (gr === 'valve') fa.setValveMounted(on);
        v.root.updateMatrixWorld(true);
      }, j, gr, on);
      await wait(60);
    };
    const shot = async (name, pos, look, fov) => {
      await pg.evaluate((p, l, f) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 60;
        v.camera.updateProjectionMatrix();
        if (v.controls) { v.controls.target.set(l[0], l[1], l[2]); v.controls.update(); }
        v.scene.updateMatrixWorld(true);
        v.render && v.render();
      }, pos, look, fov);
      await wait(220);
      const el = await pg.$('canvas');
      await el.screenshot({ path: path.join(OUT, name + '.png') });
      console.log(' shot', name);
    };
    // 初始（阀在原位、手臂在远处）
    await pg.evaluate(() => { const v = window.__twin; v.flowAction.stop && v.flowAction.stop(); });
    await shot('g0_parked', [-0.20, 2.62, 1.62], [-0.62, 2.18, 0.87], 40);
    // 贴盘
    await setPose([-0.1701, 0.7099, 0.4231], 'valve', true);
    await shot('g1_touch', [-0.20, 2.62, 1.62], [-0.62, 2.18, 0.87], 40);
    // 抬起
    await setPose([-0.1701, 0.5864, 0.4293], 'valve', true);
    await shot('g2_lifted', [-0.20, 2.62, 1.62], [-0.62, 2.18, 0.87], 40);
    // 涂胶
    await setPose([1.3740, 0.4294, 0.6046], 'valve', true);
    await shot('g3_glue', [0.30, 2.72, 0.42], [0.52, 2.30, -0.12], 38);
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
