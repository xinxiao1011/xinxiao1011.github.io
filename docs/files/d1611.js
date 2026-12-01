/* 第 115 轮 · 改前/改后 仰视取证（从台板下方看孔口，最能看出"穿过实体"还是"从孔里出来"） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9487;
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
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_ab2_' + Date.now()),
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
      const keep = new Set();
      v.placeTable.traverse(o => keep.add(o));
      v.gripSeated.traverse(o => keep.add(o));
      v.scene.traverse(o => {
        if (!o.isMesh) return;
        let p = o, ok = false;
        while (p) { if (keep.has(p)) { ok = true; break; } p = p.parent; }
        o.visible = ok;
      });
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

    // 仰视：相机在台板下方偏外，往上看孔口
    const cases = [
      ['before', 60.8, 75], ['after', 11.6, 75],
      ['before', 60.8, 95], ['after', 11.6, 95],
    ];
    for (const [tag, gap, lift] of cases) {
      await pg.evaluate(`window.__twin.setGripJawGap(${gap}); window.__twin.gripSeated.position.y = window.__baseY + ${lift}*2.386016545956327e-3;`);
      await pg.evaluate(frame([0.42, -0.52, 0.74], 0.30, 0.105, -0.20527, 2.0797 - 0.010, 0.86750));
      await pg.screenshot({ path: path.join(ROOT, '_checks', '_s115_up_' + tag + '_' + lift + '.png') });
      const info = await pg.evaluate(() => {
        const v = window.__twin, j = v.gripJaw, K = 1000 / 2.386016545956327;
        const THREE = window.__THREE;
        const nb = j.n.getWorldPosition(new THREE.Vector3()), pb = j.p.getWorldPosition(new THREE.Vector3());
        const bbg = new THREE.Box3().setFromObject(v.gripSeated);
        return { gap: +j.gapNow.toFixed(1), botMM: +((bbg.min.y - 2.1202) * K).toFixed(1) };
      });
      console.log('up', tag, lift, JSON.stringify(info));
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
