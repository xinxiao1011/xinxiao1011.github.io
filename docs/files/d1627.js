/* 第 115 轮 · 爪指开合 + 穿台板不穿模 取证 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9481;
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
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_s115_' + Date.now()),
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

    const cam = (tx, ty, tz, dir, dist, span) => `(() => {
      const THREE=window.__THREE, v=window.__twin, cam=v.camera;
      const tg=new THREE.Vector3(${tx},${ty},${tz});
      cam.position.copy(new THREE.Vector3(${dir[0]},${dir[1]},${dir[2]}).normalize().multiplyScalar(${dist}).add(tg));
      cam.up.set(0,1,0); cam.lookAt(tg);
      cam.fov=2*Math.atan(${span}/${dist})*180/Math.PI; cam.updateProjectionMatrix();
      v.controls.target.copy(tg); v.controls.update();
      v.renderer.render(v.scene, cam);
    })()`;

    const shot = async (name, js) => {
      if (js) await pg.evaluate(js);
      await pg.screenshot({ path: path.join(ROOT, '_checks', name + '.png') });
      console.log('shot', name);
    };

    // —— 1. 座上姿态（爪指收拢） ——
    const SEAT = [-0.20527, 2.0612, 0.86750];
    await shot('_s115_seated_iso', cam(SEAT[0], SEAT[1], SEAT[2], [0.55, 0.30, 0.78], 0.46, 0.135));
    await shot('_s115_seated_front', cam(SEAT[0], SEAT[1], SEAT[2], [0.10, 0.12, 1], 0.46, 0.13));
    await shot('_s115_seated_low', cam(SEAT[0], 2.0000, SEAT[2], [0.55, -0.30, 0.78], 0.40, 0.12));

    // —— 2. 跑流程一：对接 → 拔出（穿台板）→ 夹盒 ——
    await pg.evaluate(() => { window.__twin.flowAction.trigger(); });
    const t0 = Date.now();
    const marks = [
      [2.52, '_s115_f_dock'], [2.66, '_s115_f_pass1'], [2.86, '_s115_f_pass2'],
      [3.06, '_s115_f_pass3'], [3.30, '_s115_f_out'],
      [5.55, '_s115_f_open'], [5.95, '_s115_f_grip'], [6.60, '_s115_f_carry'],
    ];
    for (const [t, nm] of marks) {
      const need = t * 1000 - (Date.now() - t0);
      if (need > 0) await wait(need);
      const info = await pg.evaluate(() => {
        const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
        const gs = v.gripSeated, j = v.gripJaw;
        const bbg = new THREE.Box3().setFromObject(gs);
        const c = bbg.getCenter(new THREE.Vector3());
        const cam = v.camera;
        const tg = new THREE.Vector3(c.x, c.y + 0.03, c.z);
        cam.position.copy(new THREE.Vector3(0.55, 0.28, 0.80).normalize().multiplyScalar(0.62).add(tg));
        cam.up.set(0, 1, 0); cam.lookAt(tg);
        cam.fov = 2 * Math.atan(0.20 / 0.62) * 180 / Math.PI; cam.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update();
        v.renderer.render(v.scene, cam);
        const K = 1000 / 2.386016545956327;
        const jawZ = j ? [((j.n.getWorldPosition(new THREE.Vector3()).z - 0.8675) * K).toFixed(1)] : null;
        return { seg: fa.seg, held: fa.toolHeld, grip: +fa.toolGrip.toFixed(2), gap: j ? +j.gapNow.toFixed(1) : null,
                 topMM: +((bbg.max.y - 2.1202) * K).toFixed(1), botMM: +((bbg.min.y - 2.1202) * K).toFixed(1) };
      });
      await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
      console.log(nm, JSON.stringify(info));
    }

    // —— 3. 开合量对比（复位后，直接给定内距） ——
    await pg.evaluate(() => { window.__twin.flowAction.reset(); });
    await wait(600);
    const SEAT2 = [-0.20527, 2.0400, 0.86750];
    const setGap = g => `window.__twin.setGripJawGap(${g})`;
    await shot('_s115_gap_open', setGap(66) + ';' + cam(SEAT2[0], SEAT2[1], SEAT2[2], [0.05, 0.10, 1], 0.42, 0.125));
    await shot('_s115_gap_grip', setGap(45.4) + ';' + cam(SEAT2[0], SEAT2[1], SEAT2[2], [0.05, 0.10, 1], 0.42, 0.125));
    await shot('_s115_gap_tuck', setGap(11.6) + ';' + cam(SEAT2[0], SEAT2[1], SEAT2[2], [0.05, 0.10, 1], 0.42, 0.125));
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
