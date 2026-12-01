/* 第 116 轮 · 双杆改造后的自检 + 出图（缩回 / 伸出 两种状态，与实拍同机位） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9513;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_s116b_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1000, height: 800 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);
    const info = await pg.evaluate(() => {
      const v = window.__twin, arm = v.unloadArm, K = 0.00238555;
      const f = n => Math.round(n * 10) / 10;
      const bbOf = o => { const bb = new window.__THREE.Box3().setFromObject(o); return [f((bb.min.x - arm.group.position.x) / K), f((bb.max.x - arm.group.position.x) / K)]; };
      const rods = arm.rodCarrier ? arm.rodCarrier.children.map(c => ({ n: c.name, x: bbOf(c) })) : null;
      const oldExt = arm.group.children.filter(c => c.name.indexOf('加长段') >= 0).length;
      return {
        hasSetExt: typeof arm.setExt === 'function',
        endX: arm.endParts.map(m => f(m.position.x)).filter((v, i, a) => a.indexOf(v) === i),
        rodCarrierX: arm.rodCarrier ? f(arm.rodCarrier.position.x) : null,
        rods, oldExt, meshes: v.meshes.length,
      };
    });
    console.log(JSON.stringify(info, null, 1));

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
    });

    const shot = async (nm, js) => { if (js) await pg.evaluate(js); await wait(140); await pg.screenshot({ path: path.join(ROOT, '_checks/_s116', nm + '.png') }); console.log('shot', nm); };

    // 全机（缩回 / 伸出）
    await shot('c_idle_wide', 'window.__frame(60,258,0,[0.80,0.28,0.55],0.95,0.46)');
    await shot('c_ext_wide', 'window.__twin.unloadArm.setExt(118.8);window.__twin.unloadArm.group.updateMatrixWorld(true);window.__frame(80,258,0,[0.80,0.28,0.55],0.95,0.46)');
    // 端头特写：缩回
    await pg.evaluate('window.__twin.unloadArm.setExt(0);window.__twin.unloadArm.group.updateMatrixWorld(true)');
    await shot('c_idle_end_iso', 'window.__frame(76,254,0,[0.55,0.30,0.78],0.26,0.13)');
    await shot('c_idle_end_side', 'window.__frame(76,254,0,[0.10,0.12,1],0.26,0.13)');
    await shot('c_idle_end_top', 'window.__frame(76,254,0,[0.20,1,0.10],0.26,0.13)');
    // 端头特写：伸出
    await shot('c_ext_end_iso', 'window.__twin.unloadArm.setExt(118.8);window.__twin.unloadArm.group.updateMatrixWorld(true);window.__frame(140,256,0,[0.55,0.28,0.80],0.52,0.26)');
    await shot('c_ext_end_side', 'window.__twin.unloadArm.setExt(118.8);window.__twin.unloadArm.group.updateMatrixWorld(true);window.__frame(140,256,0,[0.08,0.10,1],0.52,0.26)');
    await shot('c_ext_end_top', 'window.__twin.unloadArm.setExt(118.8);window.__twin.unloadArm.group.updateMatrixWorld(true);window.__frame(140,256,0,[0.18,1,0.10],0.52,0.26)');
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
