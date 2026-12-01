/* round119_shots3.js —— 沿用第 118 轮验收过的隔离机位
 * 只显示「带面 / 摄像头 / 碰撞块 / 盒子」，盒子染橙、摄像头染青
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9572;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s3_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1160, height: 1000, deviceScaleFactor: 1 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1100);

    await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      document.querySelectorAll('header.topbar, aside.panel, footer.footer, .docdrawer, .hud, .overlay, #card-info, .toolbar').forEach(e => e.style.display = 'none');
      const stage = document.getElementById('stage');
      if (stage) [...stage.children].forEach(e => { if (e.tagName !== 'CANVAS') e.style.display = 'none'; });

      const keep = new Set();
      v.scene.traverse(o => {
        if (!o.isMesh || !o.name) return;
        if (o.name === '工作台_工装67' || o.name === '工作台_台面04' || o.name === '工作台_工装78') keep.add(o);
      });
      fa.box.traverse(o => { if (o.isMesh) keep.add(o); });
      v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
      for (const o of keep) o.visible = true;
      v.scene.traverse(o => { if (o.isMesh && o.name === '工作台_工装67') o.material = new T.MeshStandardMaterial({ color: 0x54b6de, roughness: 0.45, metalness: 0.15 }); });
      fa.box.traverse(o => { if (!o.isMesh) return; o.material = new T.MeshStandardMaterial({ color: 0xff8f3c, roughness: 0.6, metalness: 0.03 }); });
      fa.flowPaused = true;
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
      await wait(240);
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

    const TOP = [[0.955, 3.52, 1.02], [0.955, 2.00, 1.02], 46, [0, 0, 1]];
    await place(0.916, 1.290); await cam('h1_old_top', ...TOP);
    await place(0.916, 0.760); await cam('h2_new_top', ...TOP);

    const TRACK = [0.760, 0.950, 1.140, 1.330, 1.5135];
    for (let i = 0; i < TRACK.length; i++) { await place(0.916, TRACK[i]); await cam('k' + i + '_track', ...TOP); }

    await place(0.916, 0.760);
    await cam('m1_iso', [0.30, 3.02, 1.66], [0.98, 2.16, 0.86], 38, [0, 1, 0]);
    await place(0.916, 1.5135);
    await cam('m2_iso', [0.30, 3.02, 1.66], [0.98, 2.16, 0.86], 38, [0, 1, 0]);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
