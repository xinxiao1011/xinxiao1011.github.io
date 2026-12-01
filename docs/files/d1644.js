/* 第 116 轮 · 改前/改后同机位 + 流程近景（相机贴近机械手） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9515;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_s116c_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1000, height: 800 });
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
      s.style.width = '1000px'; s.style.height = '800px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      const arm = v.unloadArm;
      window.__arm = arm;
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
      window.__frameW = (tx, ty, tz, dir, dist, span) => {
        const T = window.__THREE, cam = v.camera, tg = new T.Vector3(tx, ty, tz);
        cam.position.copy(new T.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dist).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(span / dist) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
      };
    });

    const shot = async (nm, js) => { if (js) await pg.evaluate(js); await wait(140); await pg.screenshot({ path: path.join(ROOT, '_checks/_s116', nm + '.png') }); console.log('shot', nm); };

    // —— 改前/改后 同机位（机位与 a_now_iso / a_now_side 完全一致） ——
    await pg.evaluate('window.__isolate()');
    await shot('d_after_iso', 'window.__twin.unloadArm.setExt(118.8);window.__twin.unloadArm.group.updateMatrixWorld(true);window.__frame(120,262,0,[0.75,0.35,0.62],0.62,0.30)');
    await shot('d_after_side', 'window.__twin.unloadArm.setExt(118.8);window.__twin.unloadArm.group.updateMatrixWorld(true);window.__frame(120,262,0,[0.10,0.16,1],0.60,0.28)');
    await shot('d_idle_iso', 'window.__twin.unloadArm.setExt(0);window.__twin.unloadArm.group.updateMatrixWorld(true);window.__frame(120,262,0,[0.75,0.35,0.62],0.62,0.30)');

    // —— 流程近景 ——
    await pg.evaluate('window.__all()');
    await pg.evaluate(() => { const fa = window.__twin.flowAction; fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0; });
    let lastSeg = -1;
    const t0 = Date.now();
    while (Date.now() - t0 < 16000) {
      const s = await pg.evaluate(() => {
        const fa = window.__twin.flowAction, arm = window.__twin.unloadArm;
        return { seg: fa.seg, ext: +arm.endParts[0].position.x.toFixed(1), active: fa.active, held: fa.held9 };
      });
      if (s.seg !== lastSeg) {
        lastSeg = s.seg;
        await pg.evaluate('window.__frameW(0.60,2.06,1.98,[0.55,0.30,0.78],1.20,0.72)');
        await pg.screenshot({ path: path.join(ROOT, `_checks/_s116/g_s${String(s.seg).padStart(2, '0')}.png`) });
        console.log(`g seg ${s.seg} ext ${s.ext} held ${s.held}`);
      }
      if (!s.active) break;
      await wait(90);
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
