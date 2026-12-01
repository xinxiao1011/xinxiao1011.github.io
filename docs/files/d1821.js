/* shots120_flow3.js —— 现状（改之前）流程三：挂阀那一刻 + 涂胶那一刻，近距离看看到底对不对
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9595;
const OUT = path.join(ROOT, '_checks/_s120');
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_f3_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 950, deviceScaleFactor: 1.5 });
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

    const shot = async (name, pos, look, fov) => {
      await pg.evaluate((p, l, f) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 60;
        v.camera.updateProjectionMatrix();
        if (v.controls) { v.controls.target.set(l[0], l[1], l[2]); v.controls.update(); }
        v.scene.updateMatrixWorld(true);
        v.render && v.render();
      }, pos, look, fov);
      await wait(240);
      const el = await pg.$('canvas');
      await el.screenshot({ path: path.join(OUT, name + '.png') });
      console.log(' shot', name);
    };

    // 到 seg 1 末（贴盘那一帧）
    const A = await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.reset(); fa.trigger(); fa.stage = 2; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0; while (fa.active && fa.seg < 2 && g++ < 20000) fa.update(1 / 60);
      fa.stop(); v.scene.updateMatrixWorld(true);
      return { seg: fa.seg, held: fa.valveHeld };
    });
    console.log('[dock] ' + JSON.stringify(A));
    await shot('v1_dock', [-0.40, 2.72, 1.28], [-0.66, 2.36, 0.87], 30);
    await shot('v2_dock_side', [-1.20, 2.42, 0.88], [-0.66, 2.34, 0.87], 30);

    // 到 seg 5（涂胶第1边进行中）
    const B = await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.paused = false;
      let g = 0; while (fa.active && fa.seg < 5 && g++ < 20000) fa.update(1 / 60);
      fa.stop(); v.scene.updateMatrixWorld(true);
      return { seg: fa.seg };
    });
    console.log('[glue] ' + JSON.stringify(B));
    await shot('v3_glue', [0.34, 2.50, 0.20], [0.533, 2.10, -0.122], 26);
    await shot('v4_glue_wide', [0.15, 2.95, 0.42], [0.53, 2.14, -0.12], 34);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
