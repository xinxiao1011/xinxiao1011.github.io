/* 第 114 轮 · 射线法：法兰底面轮廓（自下向上打） / 夹爪盘顶轮廓（自上向下打） */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9453;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
      protocolTimeout: 600000, userDataDir: path.join(os.tmpdir(), 'wb_p114c_' + Date.now()),
      args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
    });
    const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
    pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 900));
    const o = await pg.evaluate(() => {
      const THREE = window.__THREE, v = window.__twin;
      v.root.updateMatrixWorld(true);
      const K = 1000 / 2.386016545956327;      // 世界单位 → 实机 mm
      const J6 = v.flowAction.rigs.J6;
      const j6 = J6.getWorldPosition(new THREE.Vector3());
      const fl = v.root.getObjectByName('IRB_J6_FLANGE');
      const rc = new THREE.Raycaster();
      rc.firstHitOnly = false;

      // ---- 1. 法兰底面：从下往上打（起点 y = j6.y - 0.12，方向 +y）
      const down = new THREE.Raycaster();
      const faces = [];
      for (let r = 0; r <= 40; r += 1) {
        for (const ang of [0, 45, 90, 135, 180, 225, 270, 315]) {
          const a = ang * Math.PI / 180;
          const org = new THREE.Vector3(j6.x + Math.cos(a) * r / K, j6.y - 0.12, j6.z + Math.sin(a) * r / K);
          down.set(org, new THREE.Vector3(0, 1, 0));
          down.far = 0.3;
          const hit = down.intersectObject(fl, false)[0];
          if (hit) faces.push({ r, y: (hit.point.y - j6.y) * K });
        }
      }
      const byR = new Map();
      for (const f of faces) {
        const cur = byR.get(f.r);
        if (!cur || f.y < cur) byR.set(f.r, f.y);      // 取最低（最靠近工具端）的命中面
      }
      // ---- 2. 夹爪盘顶：从上往下打
      const gs = v.gripSeated;
      gs.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(gs);
      let topY = bb.max.y;
      const gtop = [];
      const d2 = new THREE.Raycaster();
      for (let r = 0; r <= 40; r += 1) {
        for (const ang of [0, 45, 90, 135, 180, 225, 270, 315]) {
          const a = ang * Math.PI / 180;
          const org = new THREE.Vector3(-0.20527 + Math.cos(a) * r / K, topY + 0.06, 0.8675 + Math.sin(a) * r / K);
          d2.set(org, new THREE.Vector3(0, -1, 0));
          d2.far = 0.15;
          const hit = d2.intersectObject(gs, true)[0];
          if (hit) gtop.push({ r, y: (hit.point.y - topY) * K });
        }
      }
      const gByR = new Map();
      for (const f of gtop) {
        const cur = gByR.get(f.r);
        if (!cur || f.y > cur) gByR.set(f.r, f.y);
      }
      const fmt = m => [...m.entries()].sort((a, c) => a[0] - c[0]).map(([r, y]) => r + ':' + y.toFixed(2)).join('  ');
      return {
        j6y: +j6.y.toFixed(5), topY: +topY.toFixed(5),
        flange: fmt(byR), grip: fmt(gByR),
      };
    });
    console.log('J6 原点 y =', o.j6y, ' 夹爪盘顶 y =', o.topY);
    console.log('法兰底面 dy(mm, 相对 J6 原点，负=更靠上):');
    console.log('  ', o.flange);
    console.log('夹爪盘顶 dy(mm, 相对最高点):');
    console.log('  ', o.grip);
  } catch (e) { console.error('FAIL', e.stack || e); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
