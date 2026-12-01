/* 第 114 轮 · 出图（沿用第 113 轮已验证的取景方式） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9456;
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
      headless: 'new', protocolTimeout: 600000,
      userDataDir: path.join(os.tmpdir(), 'wb_s114_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions', '--no-first-run'],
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
      s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0'; s.style.width = '1080px'; s.style.height = '820px'; s.style.zIndex = '1';
      const v = window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
      try { v.scene.traverse(o => { if (o.isCSS2DObject) o.visible = false; }); } catch (e) { }
      document.querySelectorAll('.overlay,.label3d,.lb').forEach(e => e.remove());
    });

    const pose = await pg.evaluate(() => {
      const v = window.__twin, fa = v.flowAction, TH = window.__THREE;
      const YAX = new TH.Vector3(0, 1, 0), XAX = new TH.Vector3(1, 0, 0), ZAX = new TH.Vector3(0, 0, 1);
      const P = window.__TESTPOSE || { j1: 0.1721, j2: 0.8640, j3: 0.3030, j5: 0.4038 };
      fa.rigs.J1.quaternion.setFromAxisAngle(YAX, P.j1);
      fa.rigs.J2.quaternion.setFromAxisAngle(XAX, P.j2);
      fa.rigs.J3.quaternion.setFromAxisAngle(XAX, P.j3);
      fa.rigs.J5.quaternion.setFromAxisAngle(XAX, P.j5);
      fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
      fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, P.j1);
      v.root.updateMatrixWorld(true);
      const g = fa.rigs.J6.getWorldPosition(new TH.Vector3());
      return { j6: [+g.x.toFixed(4), +g.y.toFixed(4), +g.z.toFixed(4)] };
    });
    console.log('J6 =', pose.j6.join(', '));

    const shots = [
      // 名, 方向, 目标, 距离, 半高
      ['_s114_grip_top', [0.02, 1, 0.06], [-0.205, 2.05, 0.868], 0.42, 0.10],
      ['_s114_grip_iso', [0.62, 0.70, 0.62], [-0.205, 2.00, 0.868], 0.52, 0.13],
      ['_s114_dock_iso', [0.55, 0.42, 0.72], [-0.200, 2.135, 0.880], 0.42, 0.055],
      ['_s114_dock_side', [0.20, 0.10, 1], [-0.202, 2.135, 0.868], 0.38, 0.050],
      ['_s114_wide', [0.60, 0.40, 0.70], [-0.42, 1.98, 0.90], 1.25, 0.38],
    ];
    for (const [nm, d, t, dist, half] of shots) {
      await pg.evaluate((dir, tgt, dd, hh) => {
        const v = window.__twin, c = v.camera, TH = window.__THREE;
        const tg = new TH.Vector3(tgt[0], tgt[1], tgt[2]);
        c.position.copy(new TH.Vector3(dir[0], dir[1], dir[2]).normalize().multiplyScalar(dd).add(tg));
        c.up.set(0, 1, 0); c.lookAt(tg);
        c.fov = 2 * Math.atan(hh / dd) * 180 / Math.PI; c.updateProjectionMatrix();
        v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene, c);
      }, d, t, dist, half);
      await wait(260);
      await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
      console.log('shot', nm);
    }
  } catch (e) {
    console.error('FAIL:', e && e.stack || e);
  } finally {
    try { if (b) await b.close(); } catch (e) { }
    try { server.close(); } catch (e) { }
  }
})();
