/* 第 118 轮 · 交付图：改前（盒子插在摄像头立柱里）/ 改后（盒子在方形区域入口）+ 流程九入位 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9551;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s118_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1500, height: 940, deviceScaleFactor: 1 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    // 隐藏 HUD / 面板，只留 3D
    await pg.evaluate(() => {
      document.querySelectorAll('.hud,.panel,.side,#hud,#panel,.topbar,.bottombar').forEach(e => e.style.display = 'none');
      const v = window.__twin;
      // 关掉标签气泡，画面干净
      if (v.labels) for (const l of v.labels) { const o = l.obj || l.sprite || l; if (o && o.visible !== undefined) o.visible = false; }
      if (v.labelGroup) v.labelGroup.visible = false;
      v.render && v.render();
    });

    const cam = async (name, pos, look, fov) => {
      await pg.evaluate((p, l, f) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 60;
        v.camera.updateProjectionMatrix();
        if (v.controls) { v.controls.target.set(l[0], l[1], l[2]); v.controls.update && v.controls.update(); }
        v.render && v.render();
      }, pos, look, fov);
      await wait(280);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
      console.log('shot', name);
    };

    // 先把场景停到「盒子在传送带新落点」那一帧
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.trigger();
      let g = 0;
      while (fa.active && g++ < 6000) { fa.update(1 / 60); if (fa.seg >= 9) break; }
      fa.paused = true;
      v.render && v.render();
    });

    // A. 改前：把盒子摆回旧落点（0.961, 0.760），看它插进摄像头立柱
    await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction, T = window.__THREE;
      const keep = fa.box.position.clone();
      fa.box.position.set(0.961, 2.0673, 0.760);
      v.scene.updateMatrixWorld(true);
      window.__oldBox = keep;
      v.render && v.render();
    });
    await cam('a_before_top', [0.955, 3.55, 0.92], [0.955, 2.02, 0.92], 42);
    await cam('a_before_iso', [1.92, 2.86, 1.86], [0.93, 2.18, 0.86], 34);

    // B. 改后：盒子在新落点
    await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.box.position.set(0.916, 2.0673, 1.290);
      v.scene.updateMatrixWorld(true);
      v.render && v.render();
    });
    await cam('b_after_top', [0.918, 3.62, 1.10], [0.918, 2.02, 1.08], 46);
    await cam('b_after_iso', [2.05, 2.92, 1.95], [0.90, 2.18, 1.05], 36);

    // C. 流程九：盒子被送进方形区域最里端
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.paused = false;
      fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0;
      while (fa.active && g++ < 2000) { fa.update(1 / 60); if (fa.seg >= 3) break; }
      fa.paused = true;
      v.render && v.render();
    });
    await cam('c_pocket_top', [0.916, 3.32, 1.42], [0.916, 2.02, 1.44], 40);
    await cam('c_pocket_iso', [1.75, 2.62, 1.95], [0.90, 2.10, 1.42], 34);
    await cam('c_pocket_front', [0.916, 2.32, 2.30], [0.916, 2.06, 1.44], 34);

    console.log('errors=', errs.length ? errs : 'none');
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
