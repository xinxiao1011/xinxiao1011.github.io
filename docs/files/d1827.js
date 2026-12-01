/* shots121b.js —— 跑真实流程六到 i=6，截图夹爪夹散热器 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9608;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s121b_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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

    // 跑真实流程六到 i=6 夹住散热器，冻结
    const info = await pg.evaluate(() => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      const mm = n => +(n * 1000).toFixed(2);
      fa.reset(); fa.trigger();
      let g = 0;
      while (fa.active && g++ < 20000) {
        const s = fa.state();
        if (s.stage === 5 && s.seg === 6 && s.local > 0.3) break;
        fa.update(0.02);
      }
      const st = fa.state();
      const bb = o => new T.Box3().setFromObject(o);
      const gj = v.gripJaw;
      const hb = bb(fa.heat);
      const nb = bb(gj.n), pb = bb(gj.p);
      // 爪指内距
      const nc = nb.getCenter(new T.Vector3()), pc = pb.getCenter(new T.Vector3());
      const axis = 'z';
      const inner = nc.z > pc.z ? nb.min.z - pb.max.z : pb.min.z - nb.max.z;
      const w = hb.max.z - hb.min.z;
      return {
        stage: st.stage, seg: st.seg, gapNow: gj.gapNow, toolGrip: fa.toolGrip,
        heatBox: [hb.min.x, hb.min.y, hb.min.z, hb.max.x, hb.max.y, hb.max.z].map(x => +x.toFixed(4)),
        jawInner: mm(inner), heatW: mm(w), bite: mm(w - inner),
        njaw: [nb.min.x, nb.min.y, nb.min.z, nb.max.x, nb.max.y, nb.max.z].map(x => +x.toFixed(4)),
        pjaw: [pb.min.x, pb.min.y, pb.min.z, pb.max.x, pb.max.y, pb.max.z].map(x => +x.toFixed(4)),
      };
    });
    console.log('info', JSON.stringify(info, null, 1));

    // 相机对准散热器（用 fa.heat 的包围盒中心）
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

    // 散热器中心 (0.533, ~2.06, -0.122)
    await shot('c_grip_heat', [0.90, 2.55, 0.35], [0.53, 2.06, -0.12], 30);
    await shot('c_grip_heat_low', [0.75, 2.30, 0.22], [0.53, 2.07, -0.12], 26);
    await shot('c_grip_heat_front', [0.53, 2.30, 0.35], [0.53, 2.06, -0.12], 30);

  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
