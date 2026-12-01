/* shots120_dock.js —— 把法兰摆到三处盘面上（直接用探针解出的 j 值），拍近景看真贴合还是穿模
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9586;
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

const POSES = {
  grip: { j1: 0.1756, j2: 0.8525, j3: 0.3973 },
  cup: { j1: -0.0157, j2: 0.8455, j3: 0.4156 },
  valve: { j1: -0.1701, j2: 0.7099, j3: 0.4231 },
};
const LOOKS = {
  grip: { look: [-0.205, 2.16, 0.867], pos: [-0.06, 2.44, 1.16] },
  cup: { look: [-0.442, 2.16, 0.871], pos: [-0.30, 2.44, 1.17] },
  valve: { look: [-0.635, 2.32, 0.873], pos: [-0.49, 2.58, 1.17] },
};

(async () => {
  let b = null;
  try {
    fs.mkdirSync(OUT, { recursive: true });
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_dk_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1300, height: 950, deviceScaleFactor: 1.5 });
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

    for (const k of Object.keys(POSES)) {
      const p = POSES[k], L = LOOKS[k];
      const info = await pg.evaluate((p) => {
        const T = window.__THREE, v = window.__twin, fa = v.flowAction;
        const YAX = new T.Vector3(0, 1, 0), XAX = new T.Vector3(1, 0, 0), ZAX = new T.Vector3(0, 0, 1);
        fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p.j1);
        fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p.j2);
        fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p.j3);
        fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
        fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p.j2 - p.j3);
        fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p.j1);
        v.root.updateMatrixWorld(true);
        const j6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
        return [+j6.x.toFixed(5), +j6.y.toFixed(5), +j6.z.toFixed(5)];
      }, p);
      console.log('[' + k + '] J6 = ' + JSON.stringify(info));
      await shot('d_' + k, L.pos, L.look, 26);
      await shot('d_' + k + '_side', [L.pos[0] - 0.20, 2.24, 1.24], L.look, 24);
      await shot('d_' + k + '_top', [L.look[0], L.look[1] + 0.42, L.look[2] + 0.001], L.look, 26);
    }
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
