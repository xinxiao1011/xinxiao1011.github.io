const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const MINH = parseFloat(process.argv[2] || '0.25');
(async () => {
  await new Promise(r => server.listen(9104, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9104/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const rows = await pg.evaluate((MINH) => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const out = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry || o.name.startsWith('工作台_工装1') && o.name.includes('_clone')) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, mw = o.matrixWorld, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(mw, [(i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * k);
      const mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * k);
      const s = [0,1,2].map(a => mx[a]-mn[a]);
      if (s[1] < MINH) return;
      out.push({ n: o.name, s: s.map(x=>+x.toFixed(3)), c: [0,1,2].map(a=>+((mn[a]+mx[a])/2).toFixed(3)), y0: +mn[1].toFixed(3), y1: +mx[1].toFixed(3), mat: o.material && o.material.name });
    });
    return out.sort((a, b) => b.s[1] - a.s[1]);
  }, MINH);
  for (const r of rows) console.log(r.n.padEnd(22), 'h=' + String(r.s[1]).padEnd(6), 'size=' + r.s.join('x').padEnd(24), 'c=' + r.c.join(','), 'y=' + r.y0 + '~' + r.y1, r.mat || '');
  await b.close(); server.close();
})();
