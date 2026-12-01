/* 第 114 轮 · 实跑流程一，抓关键帧（吸取 / 抬升 / 夹盒） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9461;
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
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_f114_' + Date.now()),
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
      const c = v.camera, TH = window.__THREE;
      const tg = new TH.Vector3(-0.30, 2.10, 0.87);
      c.position.copy(new TH.Vector3(0.55, 0.50, 0.66).normalize().multiplyScalar(0.95).add(tg));
      c.up.set(0, 1, 0); c.lookAt(tg);
      c.fov = 2 * Math.atan(0.30 / 0.95) * 180 / Math.PI; c.updateProjectionMatrix();
      v.controls.target.copy(tg); v.controls.update();
    });

    await pg.evaluate(() => { window.__twin.flowAction.trigger(); });
    const t0 = Date.now();
    const marks = [[1.30, '_s114_f1_approach'], [2.52, '_s114_f2_contact'], [3.40, '_s114_f3_lifted'], [5.55, '_s114_f4_boxgrab'], [7.10, '_s114_f5_carry']];
    for (const [t, nm] of marks) {
      const need = t * 1000 - (Date.now() - t0);
      if (need > 0) await wait(need);
      const st = await pg.evaluate(() => {
        const fa = window.__twin.flowAction;
        return { stage: fa.stage, seg: fa.seg, toolHeld: fa.toolHeld, held: !!fa.held };
      });
      await pg.evaluate(() => { const v = window.__twin; v.renderer.render(v.scene, v.camera); });
      await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
      console.log(nm, JSON.stringify(st));
    }
    await pg.evaluate(() => { window.__twin.flowAction.reset(); });
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
