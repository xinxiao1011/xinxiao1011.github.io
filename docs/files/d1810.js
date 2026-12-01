/* 第 118 轮 · 交付图 v2：隐藏标签与机械臂遮挡，按默认视角方向取景 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9552;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s2_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1500, height: 940, deviceScaleFactor: 1 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    await pg.evaluate(() => {
      const v = window.__twin;
      // 关掉所有 2D 标签
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      // 隐藏 HUD 面板（保留 3D 画布）
      document.querySelectorAll('header,.sidebar,.panel,.toolbar,#app>.hud,.hudbar,.statusbar').forEach(e => e.style.display = 'none');
      v.render && v.render();
    });

    // 定位到「盒子放在新落点」那一帧
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.trigger();
      let g = 0;
      while (fa.active && g++ < 6000) { fa.update(1 / 60); if (fa.seg >= 9) break; }
      fa.paused = true;
      v.render && v.render();
    });

    const cam = async (name, pos, look, fov) => {
      await pg.evaluate((p, l, f) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 80;
        v.camera.updateProjectionMatrix();
        if (v.controls) { v.controls.target.set(l[0], l[1], l[2]); }
        v.render && v.render();
      }, pos, look, fov);
      await wait(300);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
      console.log('shot', name);
    };

    const HIDE_ARM = () => pg.evaluate(() => { const v = window.__twin; v.flowAction.rigs.J1.visible = false; v.render && v.render(); });
    const SHOW_ARM = () => pg.evaluate(() => { const v = window.__twin; v.flowAction.rigs.J1.visible = true; v.render && v.render(); });

    // —— 改前 / 改后：隐藏机械臂，只看盒子 + 传送带 + 摄像头（俯视）
    await HIDE_ARM();
    await pg.evaluate(() => { const v = window.__twin; v.flowAction.box.position.set(0.961, 2.0673, 0.760); v.scene.updateMatrixWorld(true); v.render && v.render(); });
    await cam('x1_before_top', [0.98, 3.28, 0.86], [0.98, 2.02, 0.86], 34);
    await cam('x1_before_side', [2.35, 2.42, 0.86], [0.98, 2.10, 0.86], 30);

    await pg.evaluate(() => { const v = window.__twin; v.flowAction.box.position.set(0.916, 2.0673, 1.290); v.scene.updateMatrixWorld(true); v.render && v.render(); });
    await cam('x2_after_top', [0.93, 3.30, 1.16], [0.93, 2.02, 1.14], 38);
    await cam('x2_after_side', [2.38, 2.48, 1.14], [0.93, 2.10, 1.10], 32);

    // —— 流程九：盒子送进方形区域最里端（俯视 + 正对开口）
    await pg.evaluate(async () => {
      const v = window.__twin, fa = v.flowAction;
      fa.paused = false;
      fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0;
      while (fa.active && g++ < 2000) { fa.update(1 / 60); if (fa.seg >= 3) break; }
      fa.paused = true;
      v.render && v.render();
    });
    await cam('x3_pocket_top', [0.916, 3.05, 1.40], [0.916, 2.02, 1.42], 30);
    await cam('x3_pocket_front', [0.916, 2.30, 2.42], [0.916, 2.05, 1.44], 30);
    await cam('x3_pocket_iso', [1.95, 2.55, 2.10], [0.90, 2.08, 1.40], 30);

    await SHOW_ARM();
    await cam('x4_arm_iso', [2.30, 2.86, 2.05], [0.86, 2.16, 1.02], 34);

    console.log('errors=', errs.length ? errs : 'none');
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
