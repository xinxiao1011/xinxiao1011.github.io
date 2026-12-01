/* 第 117 轮 · 全流程默认视角取样（30 帧），用于人工排查视觉穿模 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9533;
const OUT = path.join(ROOT, '_checks/_s117/sweep');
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 1200000, userDataDir: path.join(os.tmpdir(), 'wb_sw_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1280, height: 860 });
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
      s.style.width = '1280px'; s.style.height = '860px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      // 与界面默认视角同一方向，只是更近
      window.__def = () => {
        const T = window.__THREE, cam = v.camera;
        const tg = new T.Vector3(-0.05, 2.30, 0.10);
        cam.position.copy(new T.Vector3(0.62, 0.42, 0.86).normalize().multiplyScalar(2.35).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(0.92 / 2.35) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
      };
    });
    for (let s = 1; s <= 10; s++) {
      for (const frac of [0.30, 0.55, 0.80]) {
        const info = await pg.evaluate((s, frac) => {
          const fa = window.__twin.flowAction;
          fa.trigger(); fa.stage = s - 1; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
          // 先跑出总时长
          let g = 0, tot = 0;
          const dur = [0];
          while (fa.active && g++ < 9000) { fa.update(1 / 60); if (!fa.active || fa.stage !== s - 1) break; }
          tot = fa.elapsed;
          fa.trigger(); fa.stage = s - 1; fa.seg = 0; fa.t = 0; fa.elapsed = 0;
          const want = tot * frac;
          g = 0;
          while (fa.active && fa.elapsed < want && g++ < 9000) fa.update(1 / 60);
          fa.paused = true;
          return { seg: fa.seg, el: +fa.elapsed.toFixed(2) };
        }, s, frac);
        await pg.evaluate('window.__def()');
        await wait(120);
        await pg.screenshot({ path: path.join(OUT, `s${String(s).padStart(2, '0')}_${String(Math.round(frac * 100))}.png`) });
        console.log(`flow${s} ${Math.round(frac * 100)}%  seg=${info.seg} t=${info.el}`);
      }
    }
    console.log('done');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
