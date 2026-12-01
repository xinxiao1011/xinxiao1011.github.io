/* shots121.js —— 第 121 轮交付图：流程六夹爪收缩夹住散热器 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9607;
const OUT = path.join(ROOT, '_checks/_s121');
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s121_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820, deviceScaleFactor: 1.4 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    await pg.evaluate(() => {
      const v = window.__twin;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      document.querySelectorAll('header.topbar, aside.panel, footer.footer, .docdrawer, .hud, .overlay, #card-info, .toolbar').forEach(e => e.style.display = 'none');
      if (v.onResize) { try { v.onResize(); } catch (e) { } }
    });

    // 用流程六实际姿态 + 夹爪挂上，手动设 grip
    const setup = async (grip) => {
      await pg.evaluate((grip) => {
        const T = window.__THREE, v = window.__twin, fa = v.flowAction;
        const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
        // 流程六夹散热器姿态 KF6.heatGrip6
        fa.setPose({ j1: 1.3265, j2: 0.5008, j3: 0.7172, j5: 0.3528 });
        fa.setToolMounted(true);
        // 散热器放到盖子台最左格
        fa.takeHeat && fa.takeHeat();
        if (fa.heat) { fa.heat.position.set(0.533, 2.0202, -0.122); fa.heat.rotation.set(0, 0, 0); }
        // 设 grip
        const gap = 45.4 + (66.0 - 45.4) * (1 - grip) * 0.5;
        if (v.setGripJawGap) v.setGripJawGap(gap);
        v.root.updateMatrixWorld(true);
      }, grip);
      await wait(80);
    };

    const shot = async (name, pos, look, fov) => {
      await pg.evaluate((p, l, f) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.01; v.camera.far = 60;
        v.camera.updateProjectionMatrix();
        if (v.controls) { v.controls.target.set(l[0], l[1], l[2]); v.controls.update(); }
        v.scene.updateMatrixWorld(true);
        v.render && v.render();
      }, pos, look, fov);
      await wait(220);
      const el = await pg.$('canvas');
      await el.screenshot({ path: path.join(OUT, name + '.png') });
      console.log(' shot', name);
    };

    // ① 改后：grip=0.872 夹住散热器
    await setup(0.872);
    await shot('a_grip_heat', [0.85, 2.50, 0.28], [0.53, 2.05, -0.12], 30);
    await shot('a_grip_heat_low', [0.72, 2.25, 0.20], [0.53, 2.06, -0.12], 26);

    // ② 改前对比：grip=0.172 悬空（旧值）
    await setup(0.172);
    await shot('b_grip_old', [0.85, 2.50, 0.28], [0.53, 2.05, -0.12], 30);
    await shot('b_grip_old_low', [0.72, 2.25, 0.20], [0.53, 2.06, -0.12], 26);

    // 复位
    await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.setToolMounted(false);
      v.root.updateMatrixWorld(true);
    });
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
