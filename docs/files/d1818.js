/* shots119e.js —— 交付图（真彩色全场景 + 只截 canvas，避免 HTML 叠层进入画面）
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9576;
const OUT = path.join(ROOT, '_checks/_s119');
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s5_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1500, height: 1000, deviceScaleFactor: 1.5 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1100);

    await pg.evaluate(() => {
      const v = window.__twin;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      document.querySelectorAll('header.topbar, aside.panel, footer.footer, .docdrawer, .hud, .overlay, #card-info, .toolbar, .phase, .toast, .flowtip, .badge, .tip').forEach(e => e.style.display = 'none');
      if (v.onResize) try { v.onResize(); } catch (e) { }
    });
    await wait(400);
    const boxInfo = await pg.evaluate(() => {
      const c = document.querySelector('canvas');
      const r = c.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    });
    console.log('[canvas] ' + JSON.stringify(boxInfo));

    const cam = async (name, pos, look, fov, up) => {
      await pg.evaluate((p, l, f, u) => {
        const T = window.__THREE, v = window.__twin;
        // 把可能残留的 HTML 提示再藏一遍
        document.querySelectorAll('*').forEach(e => {
          const st = getComputedStyle(e);
          if (st.position === 'absolute' && e.tagName !== 'CANVAS' && !e.contains(document.querySelector('canvas'))) e.style.display = 'none';
        });
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(u[0], u[1], u[2]);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 80;
        v.camera.updateProjectionMatrix();
        if (v.controls) { v.controls.target.set(l[0], l[1], l[2]); v.controls.update(); }
        v.scene.updateMatrixWorld(true);
        v.render && v.render();
      }, pos, look, fov, up);
      await wait(280);
      const el = await pg.$('canvas');
      await el.screenshot({ path: path.join(OUT, name + '.png') });
      console.log(' shot', name);
    };

    const st = await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.reset(); fa.trigger(); fa.stage = 0; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0; while (fa.active && fa.seg < 9 && g++ < 30000) fa.update(1 / 60);
      fa.stop(); v.scene.updateMatrixWorld(true);
      return { seg: fa.seg, box: [fa.box.position.x, +fa.box.position.y.toFixed(4), fa.box.position.z] };
    });
    console.log('[F1] ' + JSON.stringify(st));

    await cam('p1_top', [0.955, 3.10, 0.80], [0.955, 2.02, 0.80], 58, [0, 0, 1]);
    await cam('p2_iso', [0.42, 2.95, 1.55], [0.99, 2.16, 0.80], 42, [0, 1, 0]);
    await cam('p3_side', [1.60, 2.62, 1.34], [0.94, 2.20, 0.78], 42, [0, 1, 0]);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
