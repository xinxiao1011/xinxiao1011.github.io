// 台面上一人高的小件：算它与最近邻件的间隙（找"孤立"的小装置）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9126, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9126/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const rows = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const list = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (/^BATCH_|台面03/.test(o.name)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, mw = o.matrixWorld, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(mw, [(i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * k);
      const mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * k);
      list.push({ n: o.name, mat: o.material && o.material.name, mn, mx, s: [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]] });
    });
    const gaps = (A, B) => {
      const d = [0,1,2].map(a => Math.max(A.mn[a] - B.mx[a], B.mn[a] - A.mx[a], 0));
      return Math.hypot(...d);
    };
    const out = [];
    for (const P of list) {
      if (P.mn[1] < 0.685 || P.mn[1] > 0.700) continue;
      const md = Math.max(...P.s);
      if (md < 0.05 || md > 0.35) continue;
      let best = 1e9, who = '';
      for (const Q of list) {
        if (Q === P) continue;
        if (Math.max(...Q.s) > 0.8) continue; // 跳过台面/大件
        const g = gaps(P, Q);
        if (g < best) { best = g; who = Q.n; }
      }
      out.push({ n: P.n, mat: P.mat, s: P.s.map(x => +x.toFixed(3)), c: P.mn.map((x, i) => +((x + P.mx[i]) / 2).toFixed(3)), gap: +best.toFixed(3), who });
    }
    return out.sort((a, b) => b.gap - a.gap);
  });
  for (const r of rows) console.log(String(r.gap).padStart(6), 'size=' + r.s.join('x').padEnd(20), 'c=' + r.c.join(','), r.n, '| 最近:', r.who);
  await b.close(); server.close();
})();
