/* 第 116 轮 · 流程九定点取帧（伸杆 / 转臂 / 夹取 / 放料 / 缩杆），相机贴近动作区 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9516;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const DUR = [0.5, 3.2, 0.6, 1.6, 1.4, 0.6, 1.2, 1.8, 1.0, 0.5, 0.9, 0.8];   // SEGS9 段时长
const PREF = DUR.map((_, i) => DUR.slice(0, i).reduce((a, b) => a + b, 0));
const MARKS = [
  [2, 0.55, 'h1_extend'],
  [3, 0.55, 'h2_turn'],
  [4, 0.95, 'h3_down'],
  [5, 1.00, 'h4_close'],
  [7, 0.55, 'h5_carry'],
  [9, 0.90, 'h6_place'],
  [11, 0.45, 'h7_retract'],
  [11, 1.00, 'h8_retracted'],
];
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_h116_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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
      window.__cam = () => {
        const T = window.__THREE, cam = v.camera, tg = new T.Vector3(0.62, 2.05, 1.98);
        cam.position.copy(new T.Vector3(0.60, 0.42, 0.68).normalize().multiplyScalar(1.30).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(0.78 / 1.30) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
      };
    });
    await pg.evaluate(() => { const fa = window.__twin.flowAction; fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0; });
    await wait(300);
    await pg.evaluate('window.__cam()');

    const done = new Set();
    const t0 = Date.now();
    while (Date.now() - t0 < 20000 && done.size < MARKS.length) {
      const st = await pg.evaluate(() => {
        const fa = window.__twin.flowAction, arm = window.__twin.unloadArm;
        return { seg: fa.seg, elapsed: fa.elapsed, active: fa.active,
                 ext: +arm.endParts[0].position.x.toFixed(1) };
      });
      for (const [seg, frac, nm] of MARKS) {
        if (done.has(nm)) continue;
        const need = PREF[seg] + frac * DUR[seg];
        if (st.elapsed >= need - 0.03) {
          done.add(nm);
          await pg.evaluate('window.__cam()');
          await pg.screenshot({ path: path.join(ROOT, '_checks/_s116', nm + '.png') });
          console.log(nm, JSON.stringify(st), 'должно t=', need.toFixed(2));
        }
      }
      if (!st.active) break;
      await wait(45);
    }
    console.log('captured', [...done].join(','));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
