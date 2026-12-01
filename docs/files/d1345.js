const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TARGET = process.argv[2] || '工作台_工装146';
const R = parseFloat(process.argv[3] || '0.30');   // 邻域半径（模型原始单位 m）
(async () => {
  await new Promise(r => server.listen(9101, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  await pg.goto('http://127.0.0.1:9101/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const info = await pg.evaluate((TARGET, R) => {
    const v = window.__twin;
    const k = 1 / (v.normalizeScale || 1);      // world → 模型原始单位
    // 收集全部 mesh 的世界包围盒（换算到模型单位，即“真实米”）
    const xf = (m, p) => {
      const e = m.elements;
      return [
        e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12],
        e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13],
        e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]
      ];
    };
    const rows = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, mw = o.matrixWorld;
      const pts = [];
      for (let i = 0; i < 8; i++) {
        pts.push(xf(mw, [(i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z]));
      }
      const mn = [0, 1, 2].map(a => Math.min(...pts.map(p => p[a])) * k);
      const mx = [0, 1, 2].map(a => Math.max(...pts.map(p => p[a])) * k);
      const c = [0, 1, 2].map(a => (mn[a] + mx[a]) / 2);
      const s = [0, 1, 2].map(a => mx[a] - mn[a]);
      rows.push({ name: o.name, c, s, mn, mx, mat: o.material && o.material.name });
    });
    const tgt = rows.find(r => r.name === TARGET);
    if (!tgt) return { err: 'not found', sample: rows.slice(0, 10) };
    const hit = rows.filter(r => r.name !== TARGET).map(r => {
      const d = Math.hypot(r.c[0] - tgt.c[0], r.c[1] - tgt.c[1], r.c[2] - tgt.c[2]);
      // 最近点距离（包围盒间距）
      let g = 0;
      for (let i = 0; i < 3; i++) {
        const gap = Math.max(tgt.mn[i] - r.mx[i], r.mn[i] - tgt.mx[i], 0);
        g += gap * gap;
      }
      return { name: r.name, d: +d.toFixed(3), gap: +Math.sqrt(g).toFixed(3), c: r.c.map(x => +x.toFixed(3)), s: r.s.map(x => +x.toFixed(3)) };
    }).filter(r => r.d <= R).sort((a, b) => a.d - b.d);
    return {
      target: { name: tgt.name, c: tgt.c.map(x => +x.toFixed(3)), s: tgt.s.map(x => +x.toFixed(3)), mn: tgt.mn.map(x => +x.toFixed(3)), mx: tgt.mx.map(x => +x.toFixed(3)), mat: tgt.mat },
      near: hit.slice(0, 40), total: hit.length
    };
  }, TARGET, R);
  console.log(JSON.stringify(info, null, 1));
  await b.close(); server.close();
})();
