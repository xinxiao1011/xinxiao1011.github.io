/* 第 115 轮 · 夹盒两帧重出（同一机位框住「爪 + 盒」，approach 不再把人裁掉） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9488;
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
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_box2_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 860 });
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
      s.style.width = '900px'; s.style.height = '860px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      window.__only = (roots) => {
        const keep = new Set();
        for (const r of roots) if (r) r.traverse(o => keep.add(o));
        v.scene.traverse(o => {
          if (!o.isMesh) return;
          let p = o, ok = false;
          while (p) { if (keep.has(p)) { ok = true; break; } p = p.parent; }
          o.visible = ok;
        });
      };
    });

    const only = 'window.__only([window.__twin.gripSeated, window.__twin.flowAction.box])';
    await pg.evaluate(only);
    await pg.evaluate(() => { window.__twin.flowAction.reset(); });
    await wait(400);
    await pg.evaluate(() => { window.__twin.flowAction.trigger(); });
    const t0 = Date.now();

    for (const [t, nm] of [[5.62, '_s115_box_approach'], [6.02, '_s115_box_grip']]) {
      const need = t * 1000 - (Date.now() - t0);
      if (need > 0) await wait(need);
      const info = await pg.evaluate(() => {
        const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
        const bbg = new THREE.Box3().setFromObject(v.gripSeated);
        const bbx = new THREE.Box3().setFromObject(fa.box);
        const cam = v.camera;
        if (!window.__fc) {
          const mid = new THREE.Vector3().addVectors(bbg.getCenter(new THREE.Vector3()), bbx.getCenter(new THREE.Vector3())).multiplyScalar(0.5);
          mid.y -= 0.010;
          window.__fc = mid;
        }
        const t2 = window.__fc;
        cam.position.copy(new THREE.Vector3(1, 0.20, 0.30).normalize().multiplyScalar(0.42).add(t2));
        cam.up.set(0, 1, 0); cam.lookAt(t2);
        cam.fov = 2 * Math.atan(0.185 / 0.42) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(t2); v.controls.update();
        v.renderer.render(v.scene, cam);
        const K = 1000 / 2.386016545956327;
        return { grip: +fa.toolGrip.toFixed(2), gap: +v.gripJaw.gapNow.toFixed(1), held: fa.toolHeld,
                 boxW: +((bbx.max.z - bbx.min.z) * K).toFixed(1), gripW: +((bbg.max.z - bbg.min.z) * K).toFixed(1),
                 boxTopToJawTip: +((bbx.max.y - bbg.min.y) * K).toFixed(1) };
      });
      await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
      console.log(nm, JSON.stringify(info));
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
