/* 第 118 轮 · 隔离对照：只显示「盒子 + 摄像头」两件，盒子染成橙色
 * 改前 (0.961, 0.760) 与改后 (0.916, 1.290) 同机位各一张，叠包围盒线框
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9554;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_s4_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1200, height: 1000, deviceScaleFactor: 1 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(1000);

    // 场景准备：只留摄像头 + 盒子 + 传送带带面；盒子染橙
    const setup = () => pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin, fa = v.flowAction;
      if (v.labelLayer) v.labelLayer.style.display = 'none';
      for (const l of (v.labels || [])) { if (l.el) l.el.style.display = 'none'; if (l.stem) l.stem.style.display = 'none'; if (l.dot) l.dot.style.display = 'none'; }
      // 隐藏除 3D 画布以外的一切 DOM（顶栏 / 左右面板 / HUD / 工具条 / 页脚 / 抽屉）
      document.querySelectorAll('header.topbar, aside.panel, footer.footer, .docdrawer, .hud, .overlay, #card-info, .toolbar').forEach(e => e.style.display = 'none');
      const stage = document.getElementById('stage');
      if (stage) [...stage.children].forEach(e => { if (e.tagName !== 'CANVAS') e.style.display = 'none'; });

      if (!window.__solo) {
        // 收集：摄像头、台面04、碰撞块、盒子
        const keep = new Set();
        v.scene.traverse(o => {
          if (!o.isMesh || !o.name) return;
          if (o.name === '工作台_工装67' || o.name === '工作台_台面04' || o.name === '工作台_工装78') keep.add(o);
        });
        fa.box.traverse(o => { if (o.isMesh) keep.add(o); });
        // 全部隐藏，再打开这几件
        v.scene.traverse(o => { if (o.isMesh) o.visible = false; });
        for (const o of keep) o.visible = true;
        // 盒子染橙
        window.__matOld = [];
        fa.box.traverse(o => {
          if (!o.isMesh) return;
          window.__matOld.push([o, o.material]);
          o.material = new T.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.55, metalness: 0.05 });
        });
        window.__solo = true;
      }
      fa.flowPaused = true;
      v.scene.updateMatrixWorld(true);
      v.render && v.render();
    });
    await setup();

    const place = (x, z) => pg.evaluate((x, z) => {
      const v = window.__twin, fa = v.flowAction;
      fa.box.position.set(x, 2.0673, z);
      fa.box.rotation.set(0, 0, 0);
      v.scene.updateMatrixWorld(true);
      v.render && v.render();
    }, x, z);

    const cam = async (name, pos, look, fov, up) => {
      await pg.evaluate((p, l, f, u) => {
        const T = window.__THREE, v = window.__twin;
        v.camera.position.set(p[0], p[1], p[2]);
        v.camera.up.set(u[0], u[1], u[2]);
        v.camera.lookAt(new T.Vector3(l[0], l[1], l[2]));
        v.camera.fov = f; v.camera.near = 0.02; v.camera.far = 60;
        v.camera.updateProjectionMatrix();
        if (v.controls) v.controls.target.set(l[0], l[1], l[2]);
        v.render && v.render();
      }, pos, look, fov, up);
      await wait(260);
      await pg.screenshot({ path: path.join(OUT, name + '.png') });
      console.log('shot', name);
    };

    await place(0.961, 0.760);
    await cam('s1_before_top', [0.955, 3.52, 1.02], [0.955, 2.0, 1.02], 46, [0, 0, 1]);
    await cam('s1_before_iso', [2.20, 2.85, 1.75], [0.95, 2.10, 0.80], 30, [0, 1, 0]);

    await place(0.916, 1.290);
    await cam('s2_after_top', [0.955, 3.52, 1.02], [0.955, 2.0, 1.02], 46, [0, 0, 1]);
    await cam('s2_after_iso', [2.20, 2.85, 1.75], [0.95, 2.10, 0.95], 30, [0, 1, 0]);

    console.log('errors=', errs.length ? errs : 'none');
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
