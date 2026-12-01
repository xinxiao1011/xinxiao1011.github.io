/* round119_shots2.js —— 正常材质（只关标签/UI）的交付图
 * e1/e2：盒子在「方形区域入口（第118轮错位）」vs「摄像头下方（本轮）」，同机位俯视
 * f0~f4：沿带面中线 0.760→1.5135 的五个时刻
 * g1/g2：斜视——盒子在镜头下方、前方是碰撞块
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9571;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s2_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1280, height: 960, deviceScaleFactor: 1 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1200);

    await pg.evaluate(() => {
      const v = window.__twin;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      document.querySelectorAll('header.topbar, aside.panel, footer.footer, .docdrawer, .hud, .overlay, #card-info, .toolbar').forEach(e => e.style.display = 'none');
      const stage = document.getElementById('stage');
      if (stage) [...stage.children].forEach(e => { if (e.tagName !== 'CANVAS') e.style.display = 'none'; });
      v.flowAction.flowPaused = true;
    });
    // 让机械臂回 rest（用公开入口）
    await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      try { fa.reset && fa.reset(); } catch (e) { }
      v.scene.updateMatrixWorld(true);
      v.render && v.render();
    });

    const cam = async (name, pos, look, fov, up) => {
      await pg.evaluate((p, l, f, u) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(u[0], u[1], u[2]);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 60;
        v.camera.updateProjectionMatrix();
        if (v.controls) { v.controls.target.set(l[0], l[1], l[2]); v.controls.update(); }
        v.scene.updateMatrixWorld(true);
        v.render && v.render();
      }, pos, look, fov, up);
      await wait(260);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
      console.log(' shot', name);
    };
    const place = (x, z) => pg.evaluate((x, z) => {
      const v = window.__twin, fa = v.flowAction;
      fa.box.position.set(x, 2.0673, z);
      fa.box.rotation.set(0, 0, 0);
      v.scene.updateMatrixWorld(true);
      v.render && v.render();
    }, x, z);

    const TOP = [[0.96, 3.85, 1.10], [0.96, 2.00, 1.10], 40, [0, 0, 1]];
    await place(0.916, 1.290); await cam('e1_old_top', ...TOP);
    await place(0.916, 0.760); await cam('e2_new_top', ...TOP);

    const TRACK = [0.760, 0.940, 1.130, 1.330, 1.5135];
    for (let i = 0; i < TRACK.length; i++) { await place(0.916, TRACK[i]); await cam('f' + i + '_track', ...TOP); }

    await place(0.916, 0.760);
    await cam('g1_iso', [0.34, 3.05, 2.05], [0.98, 2.10, 0.92], 38, [0, 1, 0]);
    await place(0.916, 1.5135);
    await cam('g2_iso', [0.34, 3.05, 2.05], [0.98, 2.10, 0.92], 38, [0, 1, 0]);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
