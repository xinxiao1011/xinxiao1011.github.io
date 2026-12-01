// 列出"水平大板"候选（dx,dz 大、dy 小），按面积排序，附带上下方零件
// node plates2.js [minArea] [yLo] [yHi]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const MINA = parseFloat(process.argv[2] || '0.06'), YLO = parseFloat(process.argv[3] || '0.55'), YHI = parseFloat(process.argv[4] || '1.20');
(async () => {
  await new Promise(r => server.listen(9133, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 600, height: 480 });
  await pg.goto('http://127.0.0.1:9133/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const rows = await pg.evaluate((MINA, YLO, YHI) => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const L = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(o.matrixWorld, [(i&1)?bb.max.x:bb.min.x, (i&2)?bb.max.y:bb.min.y, (i&4)?bb.max.z:bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * k), mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * k);
      const c = o.material && o.material.color;
      L.push({ n: o.name, mat: o.material && o.material.name, col: c ? [c.r,c.g,c.b].map(x => Math.round(x*255)) : null,
        mn, mx, s: [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]], c: [(mn[0]+mx[0])/2, (mn[1]+mx[1])/2, (mn[2]+mx[2])/2] });
    });
    const P = L.filter(o => o.s[0] > 0.22 && o.s[2] > 0.16 && o.s[1] < 0.22 && o.mx[1] > YLO && o.mn[1] < YHI)
      .map(o => ({ ...o, area: o.s[0] * o.s[2] })).filter(o => o.area >= MINA).sort((a, b) => b.area - a.area);
    return P.map(o => ({
      n: o.n, mat: o.mat, col: o.col, s: o.s.map(x => +x.toFixed(3)), c: o.c.map(x => +x.toFixed(3)),
      y: [+o.mn[1].toFixed(3), +o.mx[1].toFixed(3)],
      // 该板正上方/下方 1~30cm 内的件数量
      up: L.filter(q => q !== o && q.c[1] > o.mx[1] - 0.01 && q.c[1] < o.mx[1] + 0.30 && Math.abs(q.c[0]-o.c[0]) < o.s[0]/2 && Math.abs(q.c[2]-o.c[2]) < o.s[2]/2).length,
      dn: L.filter(q => q !== o && q.c[1] < o.mn[1] && q.c[1] > o.mn[1] - 0.35 && Math.abs(q.c[0]-o.c[0]) < o.s[0]/2 && Math.abs(q.c[2]-o.c[2]) < o.s[2]/2).length
    }));
  }, MINA, YLO, YHI);
  for (const r of rows) console.log(r.n.padEnd(20), (r.mat||'').padEnd(9), 'sz=' + r.s.join('x').padEnd(22), 'y=' + r.y.join('~').padEnd(16), 'c=' + r.c.join(',').padEnd(24), 'up=' + r.up, 'dn=' + r.dn);
  console.log('count', rows.length);
  await b.close(); server.close();
})();
