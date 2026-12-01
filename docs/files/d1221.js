// 加热台 +X 面（带三点的那面）前方净空普查：找能放件 + 张开夹爪的落点
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const PORT = 9288;
  await new Promise(r => server.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=` + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, L = [];
    v.scene.updateMatrixWorld(true);
    const tg = []; v.scene.traverse(o => { if (o.isMesh && o.visible !== false) tg.push(o); });

    // 附近障碍物清单（排除大平台）
    L.push('--- 加热台 +X 侧 0.6m 范围内的部件（尺寸 60~600mm）---');
    const hx0 = -0.3843, hzc = 0.35;
    const seen = new Set();
    const list = [];
    v.scene.traverse(o => {
      if (!o.isMesh) return;
      const bb = new T.Box3().setFromObject(o);
      if (bb.isEmpty()) return;
      const s = bb.getSize(new T.Vector3()); const c = bb.getCenter(new T.Vector3());
      if (Math.max(s.x, s.y, s.z) < 0.06 || Math.max(s.x, s.y, s.z) > 0.9) return;
      if (c.x < hx0 - 0.05 || c.x > hx0 + 0.65) return;
      if (c.z < hzc - 0.45 || c.z > hzc + 0.45) return;
      if (c.y < 1.55 || c.y > 2.60) return;
      const k = (o.name || '?') + c.toArray().map(n => n.toFixed(2)).join();
      if (seen.has(k)) return; seen.add(k);
      list.push(`${(o.name || '(无名)').padEnd(20)} x[${bb.min.x.toFixed(3)},${bb.max.x.toFixed(3)}] y[${bb.min.y.toFixed(3)},${bb.max.y.toFixed(3)}] z[${bb.min.z.toFixed(3)},${bb.max.z.toFixed(3)}]`);
    });
    L.push(list.length ? list.join('\n') : '（无）');

    // 上射线：从 1.72 往上打到 2.60，看第一处遮挡
    const rc = new T.Raycaster();
    const up = new T.Vector3(0, 1, 0), dn = new T.Vector3(0, -1, 0);
    const xs = [-0.36, -0.33, -0.30, -0.27, -0.24, -0.21, -0.18, -0.15, -0.12];
    const zs = [0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60];
    L.push('');
    L.push('上射线第一遮挡高度（--- 表示 2.60 内无遮挡；列 = z）');
    L.push('        ' + zs.map(z => z.toFixed(2).padStart(6)).join(''));
    for (const x of xs) {
      let line = `x=${x.toFixed(2)} `;
      for (const z of zs) {
        rc.set(new T.Vector3(x, 1.72, z), up); rc.far = 0.90;
        const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.001)[0];
        line += (h ? (1.72 + h.distance).toFixed(2) : ' --- ').padStart(6);
      }
      L.push(line);
    }
    // 下射线：台面高度
    L.push('');
    L.push('下射线落点高度（台面高度；列 = z）');
    L.push('        ' + zs.map(z => z.toFixed(2).padStart(6)).join(''));
    for (const x of xs) {
      let line = `x=${x.toFixed(2)} `;
      for (const z of zs) {
        rc.set(new T.Vector3(x, 2.60, z), dn); rc.far = 1.20;
        const h = rc.intersectObjects(tg, false).filter(q => q.distance > 0.001)[0];
        line += (h ? (2.60 - h.distance).toFixed(2) : ' --- ').padStart(6);
      }
      L.push(line);
    }
    return L;
  });
  console.log(out.join('\n'));
  await b.close(); server.close();
})();
