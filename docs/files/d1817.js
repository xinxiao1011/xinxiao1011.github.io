/* shots119d.js —— 第 119 轮交付图（真实场景，不隔离）
 * n1 俯视全场景：盒子落在摄像头下方带面中线上
 * n2 三分之四全场景：盒子在槽位里、上方就是摄像头
 * n3 近景：腕部擦镜头筒那一刻（残留问题取证）
 * n4 流程九终点：盒子进碰撞块最里端方形区域
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9574;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s4_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1280, height: 940, deviceScaleFactor: 1 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1100);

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

    /* 跑到流程一「盒子已放上带面」(段 8 末) */
    const info = await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.flowPaused = false;
      fa.reset();
      fa.trigger(); fa.stage = 0; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0;
      while (fa.active && fa.seg < 9 && g++ < 30000) fa.update(1 / 60);
      fa.stop();                        // 原地冻结
      v.scene.updateMatrixWorld(true);
      return { seg: fa.seg, box: [fa.box.position.x, fa.box.position.y, fa.box.position.z].map(n => +n.toFixed(4)) };
    });
    console.log('[F1 放上带面] ' + JSON.stringify(info));

    await cam('n1_full_top', [0.955, 3.55, 1.02], [0.955, 2.02, 1.02], 52, [0, 0, 1]);
    await cam('n2_full_iso', [0.22, 3.10, 2.02], [0.96, 2.10, 0.80], 40, [0, 1, 0]);

    /* 近景：腕部擦镜头筒（流程一 段 7 / elapsed≈9.0） */
    const worst = await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.reset();
      fa.trigger(); fa.stage = 0; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0;
      while (fa.active && !(fa.seg >= 7 && fa.elapsed >= 9.0) && g++ < 30000) fa.update(1 / 60);
      fa.stop();
      v.scene.updateMatrixWorld(true);
      const j6 = v.root.getObjectByName('RIG_J6') || v.root.getObjectByName('IRB_J6_FLANGE');
      return { seg: fa.seg, el: +fa.elapsed.toFixed(2) };
    });
    console.log('[最贴近时] ' + JSON.stringify(worst));
    await cam('n3_wrist_cam', [0.60, 2.62, 1.42], [1.02, 2.66, 0.76], 30, [0, 1, 0]);

    /* 流程九终点 */
    const s9 = await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.reset();
      fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0;
      while (fa.active && fa.seg < 3 && g++ < 30000) fa.update(1 / 60);
      fa.stop();
      v.scene.updateMatrixWorld(true);
      return { seg: fa.seg, box: [fa.box.position.x, fa.box.position.y, fa.box.position.z].map(n => +n.toFixed(4)) };
    });
    console.log('[F9 终点] ' + JSON.stringify(s9));
    await cam('n4_f9_end', [0.955, 3.55, 1.55], [0.955, 2.02, 1.42], 48, [0, 0, 1]);
    await cam('n5_f9_iso', [0.20, 3.05, 2.55], [0.96, 2.10, 1.35], 40, [0, 1, 0]);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
