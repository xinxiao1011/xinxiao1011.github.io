/* 第 114 轮 · 只看夹爪静置件（隐藏其余一切） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9457;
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
      headless: 'new', protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_g114_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-extensions'],
    });
    const pg = await b.newPage();
    await pg.setViewport({ width: 1000, height: 860 });
    pg.on('pageerror', e => console.log('[pageerror]', e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(800);
    const info = await pg.evaluate(() => {
      const v = window.__twin;
      const st = document.createElement('style');
      st.textContent = '#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
      document.head.appendChild(st);
      const s = document.getElementById('stage');
      s.style.position = 'fixed'; s.style.left = '0'; s.style.top = '0';
      s.style.width = '1000px'; s.style.height = '860px'; s.style.zIndex = '1';
      v.setAutoRotate(false);
      const keep = v.gripSeated;
      const kill = [];
      v.scene.traverse(o => {
        if (!o.isMesh) return;
        let p = o, inKeep = false;
        while (p) { if (p === keep) { inKeep = true; break; } p = p.parent; }
        if (!inKeep) kill.push(o);
      });
      kill.forEach(o => { o.visible = false; });
      return { name: keep.name, n: keep.children.length };
    });
    console.log('keep', info);

    const shots = [
      ['_s114_g_only_top', [0.0, 1, 0.0], [-0.2053, 2.00, 0.868], 0.36, 0.115],
      ['_s114_g_only_iso', [0.55, 0.62, 0.62], [-0.2053, 1.97, 0.868], 0.44, 0.14],
      ['_s114_g_only_front', [0.02, 0.10, 1], [-0.2053, 1.96, 0.868], 0.40, 0.12],
      ['_s114_g_only_side', [1, 0.10, 0.02], [-0.2053, 1.96, 0.868], 0.40, 0.12],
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
      await wait(200);
      await pg.screenshot({ path: path.join(ROOT, '_checks', nm + '.png') });
      console.log('shot', nm);
    }
  } catch (e) { console.error('FAIL:', e && e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
