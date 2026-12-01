/* 第 115 轮 · 夹盒 改前/改后（同一帧、同一机位，只改爪口：60.8 自然内距 vs 45.4 夹紧） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9490;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
// box3 实测的固定机位（夹紧时刻，爪 + 盒的重心）
const P = [-0.07963019988633378, 2.2155910322171946, -1.2371100223998521];

(async () => {
  let b = null;
  try {
    await new Promise((res, rej) => { server.on('error', rej); server.listen(PORT, res); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_box4_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 860 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(900);
    await pg.evaluate((P) => {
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
      window.__fixCam = () => {
        const THREE = window.__THREE, cam = v.camera, tg = new THREE.Vector3(P[0], P[1], P[2]);
        cam.position.copy(new THREE.Vector3(1, 0.20, 0.30).normalize().multiplyScalar(0.42).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(0.185 / 0.42) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
      };
    }, P);

    await pg.evaluate(() => { window.__twin.flowAction.reset(); });
    await wait(500);
    await pg.evaluate('window.__only([window.__twin.gripSeated, window.__twin.flowAction.box])');
    await pg.evaluate(() => { window.__twin.flowAction.trigger(); });

    // 轮询到「夹紧」时刻（toolGrip ≥ 0.95 且已持件）
    await pg.waitForFunction(() => {
      const fa = window.__twin.flowAction;
      return fa.toolHeld && fa.toolGrip >= 0.95;
    }, { timeout: 30000, polling: 30 });
    await wait(120);

    for (const [gap, nm] of [[60.8, '_s115_box_before'], [45.4, '_s115_box_after']]) {
      const info = await pg.evaluate(`(() => {
        const THREE=window.__THREE, v=window.__twin, fa=v.flowAction;
        window.__twin.setGripJawGap(${gap});
        window.__fixCam();
        const bb = new THREE.Box3().setFromObject(v.gripJaw.n), K = 1000/2.386016545956327;
        const bbx = new THREE.Box3().setFromObject(fa.box);
        return { gap: +v.gripJaw.gapNow.toFixed(1), boxW: +((bbx.max.z-bbx.min.z)*K).toFixed(1),
                 padN: +((bbx.max.z - bb.max.z)*K).toFixed(1), held: fa.toolHeld };
      })()`);
      await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
      console.log(nm, JSON.stringify(info));
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
