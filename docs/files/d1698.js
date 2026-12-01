/* 第 117 轮 · 按「流程 + 时刻」定点出图，用于人工核对穿模位置 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9524;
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
/* 参数：stage seg t 前缀 */
const STAGE = parseInt(process.argv[2] || '3'), SEG = parseInt(process.argv[3] || '1'), TT = parseFloat(process.argv[4] || '2.8');
const PFX = process.argv[5] || `f${STAGE}_s${SEG}`;

(async () => {
  let b = null;
  try {
    fs.mkdirSync(OUT, { recursive: true });
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_sh117_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1200, height: 860 });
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
      s.style.width = '1200px'; s.style.height = '860px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      window.__cam = (tx, ty, tz, dir, dist, span) => {
        const T = window.__THREE, cam = v.camera, tg = new T.Vector3(tx, ty, tz);
        cam.position.copy(new T.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dist).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(span / dist) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
      };
    });
    // 跑到指定时刻（先按段累积，再按 t 精确推进）
    const info = await pg.evaluate((STAGE, SEG, TT) => {
      const fa = window.__twin.flowAction;
      fa.trigger(); fa.stage = STAGE - 1;
      let guard = 0;
      while (fa.active && (fa.seg < SEG) && guard++ < 20000) fa.update(1 / 60);
      if (!fa.active) return { err: 'flow ended' };
      while (fa.active && fa.seg === SEG && fa.t < TT && guard++ < 20000) fa.update(1 / 120);
      fa.paused = true;
      return { seg: fa.seg, t: +fa.t.toFixed(2), el: +fa.elapsed.toFixed(2) };
    }, STAGE, SEG, TT);
    console.log('state', JSON.stringify(info));

    /* 取景：按机械臂当前包围盒自动定目标点与距离 */
    await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      const j1 = v.root.getObjectByName('RIG_J1');
      v.scene.updateMatrixWorld(true);
      const bb = new T.Box3().setFromObject(j1);
      const c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3()).length();
      window.__fit = (dir, k, mul) => {
        const d = new T.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(sz * k);
        window.__cam(c.x + d.x * mul, c.y + d.y * mul, c.z + d.z * mul, dir, sz * k * mul, sz * 0.62);
      };
      window.__fitC = () => [c.x, c.y, c.z, sz];
    });
    const fitc = await pg.evaluate(() => window.__fitC());
    console.log('armBox', JSON.stringify(fitc.map(x => +x.toFixed(2))));
    const shots = [
      ['iso', [0.62, 0.34, 0.71], 2.2, 1],
      ['side', [0.05, 0.20, 1.0], 2.0, 1],
      ['top', [0.06, 1.0, 0.10], 2.0, 1],
      ['front', [1.0, 0.22, 0.05], 2.0, 1],
    ];
    for (const [nm, dir, k, mul] of shots) {
      await pg.evaluate((dir, k, mul) => window.__fit(dir, k, mul), dir, k, mul);
      await wait(140);
      await pg.screenshot({ path: path.join(OUT, `${PFX}_${nm}.png`) });
      console.log('shot', `${PFX}_${nm}`);
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
