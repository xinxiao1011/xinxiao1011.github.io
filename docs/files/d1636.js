/* 第 116 轮 · 流程九逐段取证：伸缩杆 0 → 118.8 → 0 的时序 + 逐帧爪/盒间隙 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9514;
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
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_f116_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1100, height: 760 });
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
      s.style.width = '1100px'; s.style.height = '760px'; s.style.zIndex = '1';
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
      window.__state = () => {
        const T = window.__THREE, v = window.__twin, fa = v.flowAction, arm = v.unloadArm;
        const ext = arm.endParts.length ? arm.endParts[0].position.x : 0;
        const jawBB = new T.Box3();
        arm.jawParts.forEach(j => jawBB.union(new T.Box3().setFromObject(j.m)));
        const boxBB = new T.Box3().setFromObject(fa.box);
        // 爪包围盒到盒包围盒的三轴间距（>0 表示分开）
        const dx = Math.max(jawBB.min.x - boxBB.max.x, boxBB.min.x - jawBB.max.x);
        const dy = Math.max(jawBB.min.y - boxBB.max.y, boxBB.min.y - jawBB.max.y);
        const dz = Math.max(jawBB.min.z - boxBB.max.z, boxBB.min.z - jawBB.max.z);
        return {
          stage: fa.stage, seg: fa.seg, held: fa.held9,
          ext: +ext.toFixed(1), yaw: +(arm.group.rotation.y * 180 / Math.PI).toFixed(1),
          cyl: +(arm.lowerParts[0] ? -arm.lowerParts[0].position.y : 0).toFixed(1),
          jaw: +(arm.jawParts[0] ? Math.abs(arm.jawParts[0].m.position.z) : 0).toFixed(1),
          box: [+fa.box.position.x.toFixed(3), +fa.box.position.y.toFixed(3), +fa.box.position.z.toFixed(3)],
          gap: { x: +dx.toFixed(3), y: +dy.toFixed(3), z: +dz.toFixed(3) },
        };
      };
      window.__cam(0.55, 2.02, 1.92, [0.6, 0.42, 0.68], 1.75, 1.05);
    });

    await pg.evaluate(() => { const fa = window.__twin.flowAction; fa.trigger(); fa.stage = 8; fa.seg = 0; fa.t = 0; fa.elapsed = 0; });
    console.log('started stage9');

    let lastSeg = -1, n = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 16000) {
      const s = await pg.evaluate('window.__state()');
      if (s.seg !== lastSeg) {
        lastSeg = s.seg;
        await pg.evaluate('window.__cam(0.55,2.02,1.92,[0.6,0.42,0.68],1.75,1.05)');
        await pg.screenshot({ path: path.join(ROOT, `_checks/_s116/f_s${String(s.seg).padStart(2, '0')}_${n++}.png`) });
        console.log(`seg ${s.seg}`, JSON.stringify(s));
      }
      if (!(await pg.evaluate(() => window.__twin.flowAction.active))) { console.log('flow ended'); break; }
      await wait(90);
    }
    const fin = await pg.evaluate('window.__state()');
    console.log('final', JSON.stringify(fin));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
