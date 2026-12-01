// 按条件筛零件：node find.js "mat=新_深灰件" "sy<0.05" "sx>0.1" ...
// 条件形如 kx<v / kx>v，键：sx sy sz cx cy cz y0 y1
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const CONDS = process.argv.slice(2);
(async () => {
  await new Promise(r => server.listen(9108, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9108/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const rows = await pg.evaluate((CONDS) => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const out = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, mw = o.matrixWorld, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(mw, [(i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * k);
      const mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * k);
      const r = { n: o.name, mat: o.material && o.material.name,
        sx: mx[0]-mn[0], sy: mx[1]-mn[1], sz: mx[2]-mn[2],
        cx: (mn[0]+mx[0])/2, cy: (mn[1]+mx[1])/2, cz: (mn[2]+mx[2])/2, y0: mn[1], y1: mx[1] };
      const ok = CONDS.every(c => {
        const m = c.match(/^(\w+)([<>=])([\d.\-]+)$/);
        if (!m) return true;
        const [, key, op, valS] = m, val = parseFloat(valS);
        if (key === 'mat') return String(r.mat).includes(valS);
        const v = r[key];
        if (v === undefined) return true;
        return op === '<' ? v < val : op === '>' ? v > val : Math.abs(v - val) < 1e-6;
      });
      if (ok) out.push(r);
    });
    return out.sort((a, b) => a.n.localeCompare(b.n));
  }, CONDS);
  for (const r of rows) console.log(r.n.padEnd(22), 'size=' + [r.sx,r.sy,r.sz].map(x=>x.toFixed(3)).join('x').padEnd(22), 'c=' + [r.cx,r.cy,r.cz].map(x=>x.toFixed(3)).join(','), r.mat || '');
  console.log('合计', rows.length);
  await b.close(); server.close();
})();
