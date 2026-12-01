/* 第 117 轮 · 对准世界坐标出图（用于核对某个贴面/穿透点） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9529;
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
// node look_at.js 流程 段 时刻 前缀 x y z 距离
const A = process.argv.slice(2);
const STAGE = +A[0], SEG = +A[1], TT = +A[2], PFX = A[3];
const TX = +A[4], TY = +A[5], TZ = +A[6], DIST = +(A[7] || 0.35);
(async () => {
  let b = null;
  try {
    fs.mkdirSync(OUT, { recursive: true });
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_la_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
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
    const info = await pg.evaluate((STAGE, SEG, TT) => {
      const fa = window.__twin.flowAction;
      fa.trigger(); fa.stage = STAGE - 1;
      let g = 0;
      while (fa.active && fa.seg < SEG && g++ < 30000) fa.update(1 / 60);
      while (fa.active && fa.seg === SEG && fa.t < TT && g++ < 30000) fa.update(1 / 120);
      fa.paused = true;
      return { seg: fa.seg, t: +fa.t.toFixed(2), el: +fa.elapsed.toFixed(2) };
    }, STAGE, SEG, TT);
    console.log('state', JSON.stringify(info));
    const dirs = [['a', [0.55, 0.28, 0.79]], ['b', [0.09, 0.16, 0.98]], ['c', [0.75, 0.55, 0.35]]];
    for (const [nm, dir] of dirs) {
      await pg.evaluate((tx, ty, tz, dir, dist) => window.__look(tx, ty, tz, dir, dist, dist * 0.42), TX, TY, TZ, dir, DIST);
      await wait(140);
      await pg.screenshot({ path: path.join(OUT, `${PFX}_${nm}.png`) });
      console.log('shot', `${PFX}_${nm}`);
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
