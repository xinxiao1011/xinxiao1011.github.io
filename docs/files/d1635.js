/* 第 116 轮 · 交付补拍：同机位「待机缩回 / 工作伸出」两态 + 侧视流程胶片 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9519;
const OUT = path.join(ROOT, '_checks/_s116');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const DUR = [0.5, 3.2, 0.6, 1.6, 1.4, 0.6, 1.2, 1.8, 1.0, 0.5, 0.9, 0.8];
const PREF = DUR.map((_, i) => DUR.slice(0, i).reduce((a, b) => a + b, 0));
const MARKS = [
  [2, 0.60, 'k1_extend_mid'],
  [2, 0.98, 'k2_extend_full'],
  [11, 0.78, 'k7_retract_mid'],
  [11, 0.99, 'k8_retracted'],
];
const CAM_END = 'window.__frame(110, 248, 0, [0.26, 0.30, 0.92], 0.78, 0.235)';   // 端头：(两态对照)
const CAM_TOP = 'window.__frame(104, 250, 0, [0.18, 0.96, 0.22], 0.72, 0.235)';   // 俯视对照
const CAM_FLOW = 'window.__frame(140, 205, 0, [0.26, 0.30, 0.92], 0.85, 0.270)';// 流程胶片

(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_h116f_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1100, height: 800 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);
    await pg.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
      document.head.appendChild(st);
      const s = document.getElementById('stage');
      s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0';
      s.style.width = '1100px'; s.style.height = '800px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      const arm = v.unloadArm; window.__arm = arm;
      window.__isolate = () => {
        const keep = new Set(); arm.group.traverse(o => keep.add(o));
        v.scene.traverse(o => { if (o.isMesh) { let p = o, ok = false; while (p) { if (keep.has(p)) { ok = true; break; } p = p.parent; } o.visible = ok; } });
      };
      window.__all = () => { v.scene.traverse(o => { if (o.isMesh) o.visible = true; }); };
      window.__frame = (lx, ly, lz, dir, dist, span) => {
        const T = window.__THREE, cam = v.camera;
        const tg = new T.Vector3(lx, ly, lz).applyMatrix4(arm.group.matrixWorld);
        const d = new T.Vector3(dir[0], dir[1], dir[2]).transformDirection(arm.group.matrixWorld).normalize();
        cam.position.copy(d.multiplyScalar(dist).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(span / dist) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
      };
    });

    const ext = async mm => pg.evaluate(`window.__arm.setExt(${mm});window.__arm.group.updateMatrixWorld(true);`);
    const shot = async (nm, cam) => { await pg.evaluate(cam); await wait(150); await pg.screenshot({ path: path.join(OUT, nm + '.png') }); console.log('shot', nm); };

    // —— A. 隔离件：待机 / 伸出（同机位成对） ——
    await pg.evaluate('window.__isolate()');
    await ext(0);    await shot('e_iso_idle', CAM_END);
    await ext(118.8); await shot('e_iso_ext', CAM_END);
    await ext(0);    await shot('e_iso_idle_top', CAM_TOP);
    await ext(118.8); await shot('e_iso_ext_top', CAM_TOP);

    // —— B. 整机：待机 / 伸出（同机位成对） ——
    await pg.evaluate('window.__all()');
    await ext(0);    await shot('e_scn_idle', CAM_END);
    await ext(118.8); await shot('e_scn_ext', CAM_END);

    // —— C. 流程胶片：同一相对机位，看伸杆时刻 ——
    await ext(0); await shot('k0_idle', CAM_FLOW);          // 触发前的常驻待机帧
    await pg.evaluate(() => { const fa = window.__twin.flowAction; fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0; });
    await wait(250);
    const done = new Set(), t0 = Date.now();
    while (Date.now() - t0 < 22000 && done.size < MARKS.length) {
      const st = await pg.evaluate(() => {
        const fa = window.__twin.flowAction, arm = window.__twin.unloadArm;
        return { seg: fa.seg, elapsed: fa.elapsed, active: fa.active,
                 ext: +arm.endParts[0].position.x.toFixed(1), yaw: +arm.group.rotation.y.toFixed(3),
                 cyl: +(arm.cylRef === undefined ? 0 : 0) };
      });
      for (const [seg, frac, nm] of MARKS) {
        if (done.has(nm)) continue;
        if (st.elapsed >= PREF[seg] + frac * DUR[seg] - 0.03) {
          done.add(nm);
          await pg.evaluate(CAM_FLOW);
          await wait(60);
          await pg.screenshot({ path: path.join(OUT, nm + '.png') });
          console.log(nm, `seg=${st.seg} ext=${st.ext} yaw=${(st.yaw * 180 / Math.PI).toFixed(1)}`);
        }
      }
      if (!st.active) break;
      await wait(40);
    }
    console.log('captured', [...done].join(','));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
