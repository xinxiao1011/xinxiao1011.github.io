const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9105, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 860 });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.goto('http://127.0.0.1:9105/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));

  const snap = async (tag) => {
    const d = await pg.evaluate(() => {
      const v = window.__twin, B = v.belt;
      const S = v.normalizeScale, p = v.root.position;
      const gs = B.groups.map(c => {
        // 取整组子网格的世界包围盒中心 → 模型坐标
        c.g.updateMatrixWorld(true);
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        c.g.traverse(o => {
          if (!o.isMesh || !o.geometry) return;
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox;
          for (let i = 0; i < 8; i++) {
            const q = [ (i&1)?bb.max.x:bb.min.x, (i&2)?bb.max.y:bb.min.y, (i&4)?bb.max.z:bb.min.z ]
              .map((x, k) => x);
            const e = o.matrixWorld.elements;
            const w = [e[0]*q[0]+e[4]*q[1]+e[8]*q[2]+e[12], e[1]*q[0]+e[5]*q[1]+e[9]*q[2]+e[13], e[2]*q[0]+e[6]*q[1]+e[10]*q[2]+e[14]];
            for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], w[k]); mx[k] = Math.max(mx[k], w[k]); }
          }
        });
        const cw = [(mn[0]+mx[0])/2, (mn[1]+mx[1])/2, (mn[2]+mx[2])/2];
        return { name: c.g.name, offZ: +c.g.position.z.toFixed(4),
          modelY: +((p.z - cw[2]) / S).toFixed(4),
          modelZ: +((cw[1] - p.y) / S).toFixed(4),
          size: +((mx[1]-mn[1]) / S).toFixed(4) };
      });
      return { t: +B.t.toFixed(2), baseZ: +B.baseZ.toFixed(4), zStart: B.zStart, zEnd: B.zEnd, gs,
               labels: v.labels.map(L => L.spec.text) };
    });
    console.log(tag, JSON.stringify(d));
  };

  await snap('T0');
  await new Promise(r => setTimeout(r, 1500));
  await snap('T1');
  await new Promise(r => setTimeout(r, 1500));
  await snap('T2');

  // 拍一张传送带全景
  await pg.evaluate(() => {
    const v = window.__twin;
    v.setAutoRotate(false);
    const s = v.normalizeScale, p = v.root.position;
    const cv = a => [p.x + a[0] * s, p.y + a[2] * s, p.z - a[1] * s];
    const C = cv([1.00, -1.45, 0.90]);
    v.controls.minDistance = 0.02;
    v.camera.position.set(C[0] - 0.95, C[1] + 1.28, C[2] + 1.55);
    v.controls.target.set(C[0] + 0.02, C[1] + 0.02, C[2] - 0.02);
    v.camera.updateProjectionMatrix(); v.controls.update();
  });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(ROOT, '_checks', 'belt_run.png') });
  console.log('ERRS', JSON.stringify(errs));
  await b.close(); server.close();
})();
