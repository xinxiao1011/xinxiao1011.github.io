// 找「深色块 + 上方略宽的薄板」形态（加热台：底座盒 + 安装板 + 台面板）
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
  await new Promise(r => server.listen(9122, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9122/index.html?v=' + Date.now(), { waitUntil: 'load' });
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
    const out = [];
    // 台面板：薄、方形、0.04~0.28
    for (const P of list) {
      if (P.s[1] > 0.025 || Math.max(P.s[0], P.s[2]) < 0.045 || Math.max(P.s[0], P.s[2]) > 0.28) continue;
      if (P.mn[1] < 0.70 || P.mn[1] > 1.05) continue;
      // 板下 1~35mm 内的块，且块比板窄
      const boxes = list.filter(o => o !== P && o.s[1] >= 0.025 && o.s[1] <= 0.20 &&
        Math.abs(o.c[0] - P.c[0]) < 0.05 && Math.abs(o.c[2] - P.c[2]) < 0.05 &&
        o.mx[1] <= P.mn[1] + 0.004 && o.mx[1] > P.mn[1] - 0.04 &&
        Math.max(o.s[0], o.s[2]) < Math.max(P.s[0], P.s[2]) + 0.02);
      if (!boxes.length) continue;
      out.push({ P, B: boxes.sort((a, b) => b.mx[1] - a.mx[1]).slice(0, 3) });
    }
    return out.map(r => ({
      P: { n: r.P.n, mat: r.P.mat, col: r.P.col, s: r.P.s.map(x => +x.toFixed(3)), c: r.P.c.map(x => +x.toFixed(3)), y0: +r.P.mn[1].toFixed(3) },
      B: r.B.map(o => ({ n: o.n, mat: o.mat, col: o.col, s: o.s.map(x => +x.toFixed(3)), c: o.c.map(x => +x.toFixed(3)), y1: +o.mx[1].toFixed(3), gap: +(r.P.mn[1] - o.mx[1]).toFixed(3) }))
    }));
  });
  for (const r of rows) {
    console.log('P', r.P.n.padEnd(18), (r.P.mat || '').padEnd(9), 'size=' + r.P.s.join('x'), 'c=' + r.P.c.join(','), 'y0=' + r.P.y0.toFixed(3));
    for (const u of r.B) console.log('  B', u.n.padEnd(18), (u.mat || '').padEnd(9), 'size=' + u.s.join('x'), 'c=' + u.c.join(','), 'gap=' + u.gap);
  }
  console.log('组', rows.length);
  await b.close(); server.close();
})();
