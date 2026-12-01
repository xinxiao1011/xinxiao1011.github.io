/* shots120_valve.js —— 把点胶阀单独拍清楚（正前方 / 正侧方 / 俯视），看清针尖到底在哪
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9596;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_vv_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900, deviceScaleFactor: 1.5 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);
    const info = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      document.querySelectorAll('header.topbar, aside.panel, footer.footer, .docdrawer, .hud, .overlay, #card-info, .toolbar').forEach(e => e.style.display = 'none');
      if (v.onResize) { try { v.onResize(); } catch (e) { } }
      // 只显示阀组
      let vg = null;
      v.scene.traverse(o => { if (o.isMesh && /安装盘/.test(o.name || '')) { let q = o; while (q.parent && q.parent !== v.scene) q = q.parent; vg = q; } });
      v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
      vg.traverse(o => { if (o.isMesh) { o.visible = true; } });
      v.scene.updateMatrixWorld(true);
      // 每个件的 y 范围
      const parts = [];
      vg.traverse(o => {
        if (!o.isMesh) return;
        const bb = new T.Box3().setFromObject(o);
        const sz = bb.getSize(new T.Vector3());
        if (sz.length() < 0.003) return;
        parts.push([o.name, +bb.min.y.toFixed(4), +bb.max.y.toFixed(4)]);
      });
      return { parts };
    });
    console.log(JSON.stringify(info.parts, null, 0));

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
    await shot('w1_front', [-0.70, 2.20, 1.55], [-0.70, 2.18, 0.87], 30);
    await shot('w2_side', [-1.65, 2.20, 0.87], [-0.70, 2.18, 0.87], 30);
    await shot('w3_low', [-0.62, 1.95, 1.30], [-0.70, 2.05, 0.87], 32);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
