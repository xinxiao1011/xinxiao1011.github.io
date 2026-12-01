/* 第 115 轮 · 夹盒 改前/改后：同一 JS 帧内两次渲染取像素（保证位姿完全冻结，只有爪口不同） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9491;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const P = [-0.07963019988633378, 2.2155910322171946, -1.2371100223998521];

(async () => {
  let b = null;
  try {
    await new Promise((res, rej) => { server.on('error', rej); server.listen(PORT, res); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_box5_' + Date.now()),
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

    await pg.evaluate(() => { window.__twin.flowAction.reset(); });
    await wait(500);
    await pg.evaluate('window.__only([window.__twin.gripSeated, window.__twin.flowAction.box])');
    await pg.evaluate(() => { window.__twin.flowAction.trigger(); });
    await pg.waitForFunction(() => { const fa = window.__twin.flowAction; return fa.toolHeld && fa.toolGrip >= 0.95; }, { timeout: 30000, polling: 30 });
    await wait(150);

    // 同一 JS 帧内冻结 + 两次渲染取像素
    const out = await pg.evaluate((P) => {
      const THREE = window.__THREE, v = window.__twin, fa = v.flowAction, cam = v.camera;
      const tg = new THREE.Vector3(P[0], P[1], P[2]);
      const freezeFor = () => { cam.position.copy(new THREE.Vector3(1, 0.20, 0.30).normalize().multiplyScalar(0.42).add(tg)); cam.up.set(0, 1, 0); cam.lookAt(tg); cam.fov = 2 * Math.atan(0.185 / 0.42) * 180 / Math.PI; cam.updateProjectionMatrix(); };
      // 冻结：记下所有 Object3D 的局部变换，第二张前恢复
      const snap = [];
      v.scene.traverse(o => snap.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
      const restore = () => snap.forEach(([o, p, q, s]) => { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); });
      const grab = () => { v.scene.updateMatrixWorld(true); v.renderer.render(v.scene, cam); return v.renderer.domElement.toDataURL('image/png'); };

      v.setGripJawGap(60.8); freezeFor(); const a = grab();
      const gapA = v.gripJaw.gapNow;
      restore(); v.setGripJawGap(45.4); freezeFor(); const b2 = grab();
      return { a: a, b: b2, gapA: +gapA.toFixed(1), gapB: +v.gripJaw.gapNow.toFixed(1) };
    }, P);

    for (const [k, nm] of [['a', '_s115_box_before'], ['b', '_s115_box_after']]) {
      const b64 = out[k].split(',')[1];
      fs.writeFileSync(path.join(ROOT, '_checks', nm + '.png'), Buffer.from(b64, 'base64'));
      console.log(nm, 'gap', k === 'a' ? out.gapA : out.gapB);
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
