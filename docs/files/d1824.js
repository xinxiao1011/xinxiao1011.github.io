/* shots120c.js —— 第 120 轮交付图：三处「法兰盘贴盘」近景 + 吸盘/点胶阀被带走的样子
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9606;
const OUT = path.join(ROOT, '_checks/_s120c');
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s120c_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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

    const setPose = async (j, gr, on) => {
      await pg.evaluate((j, gr, on) => {
        const T = window.__THREE, v = window.__twin, fa = v.flowAction;
        const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, j[0]);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, j[1]);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, j[2]);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - j[1] - j[2]);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, j[0]);
        if (gr === 'grip') fa.setToolMounted(on);
        if (gr === 'cup') fa.setVacMounted(on);
        if (gr === 'valve') fa.setValveMounted(on);
        v.root.updateMatrixWorld(true);
      }, j, gr, on);
      await wait(60);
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

    /* ① 三处贴合近景 */
    await setPose([0.1756, 0.8525, 0.3973], 'grip', true);
    await shot('a1_grip', [-0.205, 2.30, 1.16], [-0.205, 2.10, 0.868], 26);
    await shot('a2_grip_low', [-0.205, 2.13, 1.10], [-0.205, 2.14, 0.868], 24);

    await setPose([-0.0157, 0.8455, 0.4156], 'cup', true);
    await shot('b1_cup', [-0.442, 2.30, 1.16], [-0.442, 2.10, 0.871], 26);
    await shot('b2_cup_low', [-0.442, 2.14, 1.10], [-0.442, 2.15, 0.871], 24);

    await setPose([-0.1701, 0.7099, 0.4231], 'valve', true);
    await shot('c1_valve', [-0.635, 2.46, 1.16], [-0.660, 2.26, 0.873], 26);
    await shot('c2_valve_low', [-0.635, 2.30, 1.12], [-0.660, 2.31, 0.873], 24);

    /* ② 带走的样子 */
    await setPose([-0.0157, 0.7119, 0.4443], 'cup', true);        // 吸盘抬到高位
    await shot('d1_cup_carry', [-0.442, 2.55, 1.34], [-0.442, 2.16, 0.871], 30);

    await setPose([-0.1701, 0.5864, 0.4293], 'valve', true);      // 阀抬到高位
    await shot('e1_valve_up', [-0.660, 2.60, 1.42], [-0.660, 2.24, 0.873], 30);

    /* ③ 涂胶（流程三中段） */
    await setPose([1.3740, 0.4294, 0.6046], 'valve', true);
    await shot('f1_glue_A', [0.42, 2.62, 0.28], [0.53, 2.24, -0.12], 30);
    await shot('f2_glue_wide', [0.30, 2.90, 0.55], [0.50, 2.28, -0.10], 34);
    await setPose([1.3544, 0.3774, 0.5562], 'valve', true);
    await shot('f3_glue_up', [0.35, 2.95, 0.50], [0.53, 2.35, -0.12], 34);

    /* 复位 */
    await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction;
      fa.setValveMounted(false); fa.setVacMounted(false); fa.setToolMounted(false);
      v.root.updateMatrixWorld(true);
    });
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
