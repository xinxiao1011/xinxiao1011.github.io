/* 第 118 轮 · 交付图 v3：正俯视同机位 改前/改后 + 方形区域 + 法兰与立柱近景 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9553;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s3_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    await pg.evaluate(() => {
      const v = window.__twin;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      document.querySelectorAll('header,.sidebar,.panel,.toolbar,.statusbar').forEach(e => e.style.display = 'none');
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
      await wait(300);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
      console.log('shot', name);
    };

    // 跑到流程一段 9（盒子已放好）
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.trigger();
      let g = 0;
      while (fa.active && g++ < 6000) { fa.update(1 / 60); if (fa.seg >= 9) break; }
      fa.paused = true;
      v.render && v.render();
    });

    // 正俯视：画面上方 = +z（传送带末端方向），隐藏机械臂
    await pg.evaluate(() => { const v = window.__twin; v.flowAction.rigs.J1.visible = false; v.flowAction.box.position.set(0.961, 2.0673, 0.760); v.scene.updateMatrixWorld(true); });
    await cam('z1_before_top', [0.955, 3.62, 0.98], [0.955, 2.0, 0.98], 46, [0, 0, 1]);
    await pg.evaluate(() => { const v = window.__twin; v.flowAction.box.position.set(0.916, 2.0673, 1.290); v.scene.updateMatrixWorld(true); });
    await cam('z2_after_top', [0.955, 3.62, 0.98], [0.955, 2.0, 0.98], 46, [0, 0, 1]);

    // 方形区域（流程九 段 2 末）
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.paused = false;
      fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0;
      while (fa.active && g++ < 2000) { fa.update(1 / 60); if (fa.seg >= 3) break; }
      fa.paused = true;
    });
    await cam('z3_pocket_top', [0.916, 3.10, 1.44], [0.916, 2.0, 1.44], 42, [0, 0, 1]);
    await cam('z3_pocket_side', [2.25, 2.36, 1.44], [0.92, 2.05, 1.44], 30, [0, 1, 0]);

    // 法兰与立柱近景（流程一 段 8 末，机械臂可见）
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.paused = false; fa.rigs && null;
      fa.trigger();
      let g = 0;
      while (fa.active && g++ < 6000) { fa.update(1 / 60); if (fa.seg >= 8) break; }
      fa.paused = true;
    });
    await pg.evaluate(() => { const v = window.__twin; v.flowAction.rigs.J1.visible = true; });
    await cam('z4_flange_side', [1.98, 2.62, 1.30], [0.90, 2.30, 1.20], 34, [0, 1, 0]);
    await cam('z4_flange_top', [0.92, 3.30, 1.30], [0.92, 2.0, 1.10], 40, [0, 0, 1]);

    console.log('errors=', errs.length ? errs : 'none');
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
