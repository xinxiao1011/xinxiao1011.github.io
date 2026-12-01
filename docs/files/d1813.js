/* 第 118 轮 · 补拍方形区域与整机（干净 UI，不隐藏设备） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9555;
const OUT = path.join(ROOT, '_checks/_s118');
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
    await pg.setViewport({ width: 1200, height: 1000, deviceScaleFactor: 1 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    await pg.evaluate(() => {
      const v = window.__twin;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      document.querySelectorAll('header.topbar, aside.panel, footer.footer, .docdrawer, .hud, .overlay, #card-info, .toolbar').forEach(e => e.style.display = 'none');
      const stage = document.getElementById('stage');
      if (stage) [...stage.children].forEach(e => { if (e.tagName !== 'CANVAS') e.style.display = 'none'; });
    });

    const cam = async (name, pos, look, fov, up) => {
      await pg.evaluate((p, l, f, u) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(u[0], u[1], u[2]);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 80;
        v.camera.updateProjectionMatrix();
        if (v.controls) v.controls.target.set(l[0], l[1], l[2]);
        v.render && v.render();
      }, pos, look, fov, up);
      await wait(280);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
      console.log('shot', name);
    };

    // —— 流程九：盒子在方形区域最里端
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0;
      while (fa.active && g++ < 2000) { fa.update(1 / 60); if (fa.seg >= 3) break; }
      fa.paused = true;
      v.render && v.render();
    });
    await cam('w1_pocket_top', [0.916, 3.06, 1.44], [0.916, 2.0, 1.44], 40, [0, 0, 1]);
    await cam('w2_pocket_iso', [1.62, 2.72, 2.12], [0.90, 2.08, 1.42], 32, [0, 1, 0]);

    // —— 流程一 段 8 末：机械臂在盒子上方（可见）
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.paused = false;
      fa.trigger();
      let g = 0;
      while (fa.active && g++ < 6000) { fa.update(1 / 60); if (fa.seg >= 8) break; }
      fa.paused = true;
      v.render && v.render();
    });
    await cam('w3_arm_iso', [2.05, 2.92, 2.02], [0.82, 2.20, 0.98], 32, [0, 1, 0]);

    console.log('errors=', errs.length ? errs : 'none');
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
