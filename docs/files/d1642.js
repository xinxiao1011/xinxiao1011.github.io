/* 第 116 轮 · 横梁端头特写（看清楚端面形状 / 现在那块"伸长块"长什么样） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9512;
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
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_s116_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1000, height: 800 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);
    await pg.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
      document.head.appendChild(st);
      const s = document.getElementById('stage');
      s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0';
      s.style.width = '1000px'; s.style.height = '800px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      const arm = v.unloadArm;
      const keep = new Set(); arm.group.traverse(o => keep.add(o));
      v.scene.traverse(o => { if (o.isMesh) { let p = o, ok = false; while (p) { if (keep.has(p)) { ok = true; break; } p = p.parent; } o.visible = ok; } });
      window.__arm = arm;
      window.__localToWorld = (x, y, z) => new window.__THREE.Vector3(x, y, z).applyMatrix4(arm.group.matrixWorld);
      window.__frame = (lx, ly, lz, dir, dist, span) => {
        const T = window.__THREE, cam = v.camera, tg = window.__localToWorld(lx, ly, lz);
        const d = new T.Vector3(dir[0], dir[1], dir[2]).transformDirection(arm.group.matrixWorld).normalize();
        cam.position.copy(d.multiplyScalar(dist).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(span / dist) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
      };
    });

    const shot = async (nm, js) => { if (js) await pg.evaluate(js); await wait(120); await pg.screenshot({ path: path.join(ROOT, '_checks/_s116', nm + '.png') }); console.log('shot', nm); };

    // A. 当前状态（含"伸长块"）
    await shot('a_now_iso', 'window.__frame(120,262,0,[0.75,0.35,0.62],0.62,0.30)');
    await shot('a_now_side', 'window.__frame(120,262,0,[0.10,0.16,1],0.60,0.28)');
    // B. 退回 STL 出厂姿态 + 藏掉加长段
    await pg.evaluate(() => {
      const arm = window.__arm;
      arm.endParts.forEach(m => { m.position.x = 0; });
      arm.lowerParts.forEach(m => { m.position.y = 0; });
      arm.jawParts.forEach(j => { j.m.position.z = 0; });
      arm.group.children.forEach(c => { if (c.name.indexOf('横梁加长段') >= 0) c.visible = false; });
      arm.group.updateMatrixWorld(true);
    });
    await shot('b_stl_iso', 'window.__frame(90,262,0,[0.75,0.35,0.62],0.40,0.19)');
    await shot('b_stl_side', 'window.__frame(88,262,0,[0.08,0.14,1],0.38,0.18)');
    await shot('b_stl_end', 'window.__frame(73,262,0,[1,0.05,0.10],0.24,0.13)');
    await shot('b_stl_top', 'window.__frame(90,262,0,[0.25,1,0.12],0.34,0.17)');
    await shot('b_stl_low', 'window.__frame(95,255,0,[0.55,-0.25,0.75],0.34,0.16)');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
