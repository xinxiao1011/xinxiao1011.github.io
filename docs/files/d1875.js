/* 第 117 轮 · 只显示「机械臂 + 指定零件」，看清相对关系 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9536;
const OUT = path.join(ROOT, '_checks/_s117');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const A = process.argv.slice(2);
const STAGE = +A[0], SEG = +A[1], TT = +A[2], PFX = A[3], PART = A[4];
const TX = +A[5], TY = +A[6], TZ = +A[7], DIST = +(A[8] || 0.5);
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_iso_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1100, height: 800 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);
    await pg.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
      document.head.appendChild(st);
      const s = document.getElementById('stage');
      s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0';
      s.style.width = '1100px'; s.style.height = '800px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      window.__look = (tx, ty, tz, dir, dist, span) => {
        const T = window.__THREE, cam = v.camera, tg = new T.Vector3(tx, ty, tz);
        cam.position.copy(new T.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dist).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(span / dist) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
      };
    });
    const info = await pg.evaluate((STAGE, SEG, TT, PART) => {
      const v = window.__twin, fa = v.flowAction;
      fa.trigger(); fa.stage = STAGE - 1;
      let g = 0;
      while (fa.active && fa.seg < SEG && g++ < 30000) fa.update(1 / 60);
      while (fa.active && fa.seg === SEG && fa.t < TT && g++ < 30000) fa.update(1 / 120);
      fa.paused = true;
      // 只显示：臂子树 + 指定零件
      const j1 = v.root.getObjectByName('RIG_J1');
      const keep = new Set(); j1.traverse(o => keep.add(o));
      const t = v.scene.getObjectByName(PART);
      if (t) t.traverse(o => keep.add(o));
      v.scene.traverse(o => { if (o.isMesh) { let p = o, ok = false; while (p) { if (keep.has(p)) { ok = true; break; } p = p.parent; } o.visible = ok; } });
      const T = window.__THREE;
      const bb = new T.Box3().setFromObject(t);
      return { seg: fa.seg, t: +fa.t.toFixed(2), part: PART, bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(3)) };
    }, STAGE, SEG, TT, PART);
    console.log(JSON.stringify(info));
    const dirs = [['a', [0.55, 0.28, 0.79]], ['b', [0.05, 0.12, 1]], ['c', [1, 0.10, 0.10]], ['t', [0.1, 1, 0.1]]];
    for (const [nm, dir] of dirs) {
      await pg.evaluate((tx, ty, tz, dir, dist) => window.__look(tx, ty, tz, dir, dist, dist * 0.55), TX, TY, TZ, dir, DIST);
      await wait(140);
      await pg.screenshot({ path: path.join(OUT, `${PFX}_${nm}.png`) });
      console.log('shot', `${PFX}_${nm}`);
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
