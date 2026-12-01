// 找「方块 + 紧贴其上的薄板」叠层（不限材质颜色）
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
  await new Promise(r => server.listen(9121, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9121/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const rows = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const list = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, mw = o.matrixWorld, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(mw, [(i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * k);
      const mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * k);
      const c = o.material && o.material.color;
      list.push({ n: o.name, mat: o.material && o.material.name, col: c ? [c.r, c.g, c.b].map(x => Math.round(x * 255)) : null,
        mn, mx, s: [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]], c: [(mn[0]+mx[0])/2, (mn[1]+mx[1])/2, (mn[2]+mx[2])/2] });
    });
    // 板：薄（sy<0.03）、平面尺寸 0.04~0.30、顶面 y>0.70
    const plates = list.filter(o => o.s[1] < 0.03 && Math.max(o.s[0], o.s[2]) > 0.04 && Math.max(o.s[0], o.s[2]) < 0.32 && o.mx[1] > 0.70);
    const out = [];
    for (const P of plates) {
      // 板下方 30mm 内、xz 中心接近的实体块（sy>=0.03）
      const boxes = list.filter(o => o !== P && o.s[1] >= 0.028 && o.s[1] < 0.30 &&
        Math.abs(o.c[0] - P.c[0]) < 0.08 && Math.abs(o.c[2] - P.c[2]) < 0.08 &&
        o.mx[1] <= P.mn[1] + 0.006 && o.mx[1] > P.mn[1] - 0.06);
      if (!boxes.length) continue;
      out.push({ P: { n: P.n, mat: P.mat, col: P.col, s: P.s, c: P.c, y: P.mn[1] }, B: boxes.map(o => ({ n: o.n, mat: o.mat, col: o.col, s: o.s, c: o.c, gap: +(P.mn[1] - o.mx[1]).toFixed(3) })).sort((a, b) => a.gap - b.gap).slice(0, 3) });
    }
    return out;
  });
  for (const r of rows) {
    console.log('P', r.P.n.padEnd(16), (r.P.mat || '').padEnd(9), 'col=' + (r.P.col || []).join('/'), 'size=' + r.P.s.map(x => x.toFixed(3)).join('x'), 'c=' + r.P.c.map(x => x.toFixed(3)).join(','), 'y0=' + r.P.y.toFixed(3));
    for (const u of r.B) console.log('  B', u.n.padEnd(16), (u.mat || '').padEnd(9), 'col=' + (u.col || []).join('/'), 'size=' + u.s.map(x => x.toFixed(3)).join('x'), 'c=' + u.c.map(x => x.toFixed(3)).join(','), 'gap=' + u.gap);
  }
  console.log('组合', rows.length);
  await b.close(); server.close();
})();
