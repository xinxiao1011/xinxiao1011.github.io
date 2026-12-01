/* round119_shots.js —— 第 119 轮交付图素材
 *
 * A. 同机位对照：盒子在 z 1.290（第 118 轮的错位）vs z 0.760（摄像头下方）
 *    —— 俯视 + 斜视，隔离显示「盒子 / 摄像头 / 带面 / 碰撞块」
 * B. 轨迹胶片：盒子沿带面中线 0.760 → 1.5135 的五个时刻（俯视）
 * C. 整机：机械手在摄像头下方放盒时的实际净空
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9562;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s119b_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1280, height: 1000, deviceScaleFactor: 1 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    const hideUI = () => pg.evaluate(() => {
      const v = window.__twin;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      document.querySelectorAll('header.topbar, aside.panel, footer.footer, .docdrawer, .hud, .overlay, #card-info, .toolbar').forEach(e => e.style.display = 'none');
      const stage = document.getElementById('stage');
      if (stage) [...stage.children].forEach(e => { if (e.tagName !== 'CANVAS') e.style.display = 'none'; });
    });
    await hideUI();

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
      await wait(220);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
      console.log(' shot', name);
    };

    /* ---------- 隔离：只留 摄像头 / 带面 / 碰撞块 / 盒子 ---------- */
    await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      const keep = new Set();
      v.scene.traverse(o => {
        if (!o.isMesh || !o.name) return;
        if (o.name === '工作台_工装67' || o.name === '工作台_台面04' || o.name === '工作台_工装78') keep.add(o);
      });
      fa.box.traverse(o => { if (o.isMesh) keep.add(o); });
      v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
      for (const o of keep) o.visible = true;
      // 摄像头染青、盒子染橙，便于区分
      v.scene.traverse(o => {
        if (o.isMesh && o.name === '工作台_工装67') o.material = new T.MeshStandardMaterial({ color: 0x6fb6d8, roughness: 0.5, metalness: 0.1 });
      });
      fa.box.traverse(o => {
        if (!o.isMesh) return;
        o.material = new T.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.55, metalness: 0.05 });
      });
      fa.flowPaused = true;
      v.scene.updateMatrixWorld(true);
      v.render && v.render();
    });

    const place = (x, z) => pg.evaluate((x, z) => {
      const v = window.__twin, fa = v.flowAction;
      fa.box.position.set(x, 2.0673, z);
      fa.box.rotation.set(0, 0, 0);
      v.scene.updateMatrixWorld(true);
      v.render && v.render();
    }, x, z);

    /* ---------- A. 同机位对照 ---------- */
    // 正俯视：能同时看到摄像头立柱截面（x 1.15~1.19）与盒子（x 0.861~0.971）
    await place(0.916, 1.290);
    await cam('a1_old_top', [0.98, 3.60, 1.14], [0.98, 2.00, 1.14], 42, [0, 0, 1]);
    await place(0.916, 0.760);
    await cam('a2_new_top', [0.98, 3.60, 1.14], [0.98, 2.00, 1.14], 42, [0, 0, 1]);

    // 斜视：从带面前方看「盒子 — 摄像头立柱」的空间关系
    await place(0.916, 1.290);
    await cam('b1_old_iso', [0.36, 3.00, 1.92], [0.99, 2.16, 0.86], 40, [0, 1, 0]);
    await place(0.916, 0.760);
    await cam('b2_new_iso', [0.36, 3.00, 1.92], [0.99, 2.16, 0.86], 40, [0, 1, 0]);

    /* ---------- B. 轨迹胶片（俯视，同机位） ---------- */
    const TRACK = [0.760, 0.980, 1.200, 1.380, 1.5135];
    for (let i = 0; i < TRACK.length; i++) {
      await place(0.916, TRACK[i]);
      await cam('c' + i + '_track_' + i, [0.94, 3.95, 1.16], [0.94, 2.00, 1.16], 40, [0, 0, 1]);
    }

    /* ---------- C. 整机：恢复正常显示，机械手停在放盒姿态 ---------- */
    await pg.evaluate(() => window.location.reload());
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1200);
    await hideUI();
    await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.trigger(); fa.stage = 0; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
      let g = 0;
      while (fa.active && fa.seg < 9 && g++ < 20000) fa.update(1 / 60);
      fa.flowPaused = true;
      v.scene.updateMatrixWorld(true);
      v.render && v.render();
    });
    await cam('d1_wide', [2.55, 3.55, 2.95], [0.55, 2.05, 0.55], 34, [0, 1, 0]);
    await cam('d2_arm', [1.75, 3.15, 1.72], [0.90, 2.30, 0.78], 30, [0, 1, 0]);
    // 腕部与摄像头的近景（判断是「贴面」还是「肉眼穿模」）
    await cam('d3_wrist', [0.30, 2.86, 1.42], [1.02, 2.72, 0.76], 26, [0, 1, 0]);
    await cam('d4_wrist_top', [1.02, 3.30, 0.76], [1.02, 2.20, 0.76], 30, [0, 0, 1]);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
