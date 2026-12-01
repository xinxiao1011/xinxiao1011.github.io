/* 第 114 轮 · 跟随相机跑流程：看夹爪带着盒子，量盒子与爪指的相对位置 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9462;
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
    await new Promise((res, rej) => { server.on('error', rej); server.listen(PORT, res); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_f2_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1080, height: 820 });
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
      s.style.width = '1080px'; s.style.height = '820px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
    });

    await pg.evaluate(() => { window.__twin.flowAction.trigger(); });
    const t0 = Date.now();
    const marks = [
      [2.45, '_s114_g_contact', 'dock'],
      [3.45, '_s114_g_lift', 'grip'],
      [5.65, '_s114_g_box1', 'grip'],
      [7.30, '_s114_g_box2', 'grip'],
    ];
    for (const [t, nm] of marks) {
      const need = t * 1000 - (Date.now() - t0);
      if (need > 0) await wait(need);
      const info = await pg.evaluate(() => {
        const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
        const gs = v.gripSeated;
        const bbg = new THREE.Box3().setFromObject(gs);
        const bbx = new THREE.Box3().setFromObject(fa.box);
        const c = bbg.getCenter(new THREE.Vector3());
        const cam = v.camera;
        const tg = new THREE.Vector3(c.x, c.y + 0.02, c.z);
        cam.position.copy(new THREE.Vector3(0.62, 0.30, 0.72).normalize().multiplyScalar(0.62).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(0.22 / 0.62) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
        const K = 1000 / 2.386016545956327;
        return {
          stage: fa.stage, seg: fa.seg, toolHeld: fa.toolHeld, held: !!fa.held,
          grip: { top: +((bbg.max.y - 2.1274) * K).toFixed(1), bot: +((bbg.min.y - 2.1274) * K).toFixed(1) },
          box: { top: +((bbx.max.y - 2.1274) * K).toFixed(1), bot: +((bbx.min.y - 2.1274) * K).toFixed(1) },
          boxVsGripBot: +((bbx.max.y - bbg.min.y) * K).toFixed(1),
        };
      });
      await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
      console.log(nm, JSON.stringify(info));
    }
    await pg.evaluate(() => { window.__twin.flowAction.reset(); });
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
