/* shots120_ident.js —— 认清末端放置台上的三处「法兰盘」
 * 同一机位（仿用户截图：从上方斜看）分别把三件染橙，其余半透明，确认圆盘到底在哪。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9582;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_i_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1.5 });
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
    await wait(300);

    /* 先拍一张原样（不染色）看整体 */
    const cam = async (name, pos, look, fov) => {
      await pg.evaluate((p, l, f) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(0, 1, 0);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 80;
        v.camera.updateProjectionMatrix();
        if (v.controls) { v.controls.target.set(l[0], l[1], l[2]); v.controls.update(); }
        v.scene.updateMatrixWorld(true);
        v.render && v.render();
      }, pos, look, fov);
      await wait(260);
      const el = await pg.$('canvas');
      await el.screenshot({ path: path.join(OUT, name + '.png') });
      console.log(' shot', name);
    };

    const TINT = async (names) => {
      await pg.evaluate((names) => {
        const T = window.__THREE, v = window.__twin;
        v.scene.traverse(o => {
          if (!o.isMesh) return;
          if (!o.userData.__origMat) { o.userData.__origMat = o.material; }
          o.material = o.userData.__origMat;
          o.visible = true;
        });
        // 只留末端放置台一带：台板、工装、三件、点胶阀整组
        v.scene.traverse(o => {
          if (!o.isMesh) return;
          const nm = o.name || '';
          const keep = /工装01|工装06|台面01|末端放置台_|喷胶阀|GRIP_|CUP_|PLACE_TABLE/.test(nm) || (o.parent && /喷胶阀|GRIP_SEATED|CUP_SEATED|PLACE_TABLE/.test(o.parent.name || ''));
          if (!keep) o.visible = false;
        });
        for (const nm of names) {
          v.scene.traverse(o => {
            if (o.isMesh && (o.name === nm || (o.parent && o.parent.name === nm))) {
              o.visible = true;
              o.material = new T.MeshStandardMaterial({ color: 0xff8f3c, roughness: 0.55, metalness: 0.05 });
            }
          });
        }
        v.scene.updateMatrixWorld(true);
        v.render && v.render();
      }, names);
      await wait(200);
    };

    const LOOK = [-0.48, 2.06, 0.87];
    const POS = [-0.18, 2.92, 1.62];

    await TINT([]); await cam('i0_raw', POS, LOOK, 34);

    await TINT(['末端放置台_夹爪01', '末端放置台_夹爪01_JAW_N', '末端放置台_夹爪01_JAW_P']);
    await cam('i1_grip', POS, LOOK, 34);
    await cam('i1_grip_top', [-0.205, 2.62, 0.868], [-0.205, 2.12, 0.868], 30);

    await TINT(['末端放置台_吸盘01_alu', '末端放置台_吸盘01_rubber']);
    await cam('i2_cup', POS, LOOK, 34);
    await cam('i2_cup_top', [-0.442, 2.62, 0.871], [-0.442, 2.12, 0.871], 30);

    await TINT(['喷胶阀 · 安装盘']);
    await cam('i3_valve', POS, LOOK, 34);
    await cam('i3_valve_top', [-0.635, 2.80, 0.873], [-0.635, 2.26, 0.873], 34);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
