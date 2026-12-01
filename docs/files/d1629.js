/* 只留「末端放置台 + 夹爪」，按抬升量逐级看爪指穿台板 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9482;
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
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_so_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1000, height: 820 });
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
      s.style.width = '1000px'; s.style.height = '820px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      // 只留台体 + 夹爪
      const keep = new Set();
      v.placeTable.traverse(o => keep.add(o));
      v.gripSeated.traverse(o => keep.add(o));
      v.scene.traverse(o => {
        if (!o.isMesh) return;
        let p = o, ok = false;
        while (p) { if (keep.has(p)) { ok = true; break; } p = p.parent; }
        if (!ok) o.visible = false;
      });
      window.__lift = 0;
      window.__baseY = v.gripSeated.position.y;
    });

    const frame = (dir, dist, span, tx, ty, tz) => `(() => {
      const THREE=window.__THREE, v=window.__twin, cam=v.camera;
      const tg=new THREE.Vector3(${tx},${ty},${tz});
      cam.position.copy(new THREE.Vector3(${dir[0]},${dir[1]},${dir[2]}).normalize().multiplyScalar(${dist}).add(tg));
      cam.up.set(0,1,0); cam.lookAt(tg);
      cam.fov=2*Math.atan(${span}/${dist})*180/Math.PI; cam.updateProjectionMatrix();
      v.controls.target.copy(tg); v.controls.update();
      v.renderer.render(v.scene, cam);
    })()`;

    const L = [0, 40, 63, 75, 90, 105, 120, 140];
    for (const l of L) {
      await pg.evaluate(`window.__twin.gripSeated.position.y = window.__baseY + ${l}*2.386016545956327e-3`);
      await pg.evaluate(frame([0.45, 0.22, 1], 0.60, 0.20, -0.20527, 2.075, 0.86750));
      await pg.screenshot({ path: path.join(ROOT, '_checks', '_s115_solo_' + String(l).padStart(3, '0') + '.png') });
      console.log('solo', l);
    }
    // 近距特写（爪指与孔口）
    await pg.evaluate('window.__twin.gripSeated.position.y = window.__baseY');
    await pg.evaluate(frame([0.30, -0.05, 1], 0.30, 0.085, -0.20527, 2.045, 0.86750));
    await pg.screenshot({ path: path.join(ROOT, '_checks', '_s115_solo_closeup.png') });
    console.log('closeup');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
