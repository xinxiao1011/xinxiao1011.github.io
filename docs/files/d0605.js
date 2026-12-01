// 把全部网格的名字/尺寸/中心/包围盒/材质导出成一行一件（可 grep）
// node dump.js out.txt
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const OUT = process.argv[2] || 'dump.txt';
(async () => {
  await new Promise(r => server.listen(9181, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 600, height: 480 });
  await pg.goto('http://127.0.0.1:9181/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const lines = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const rows = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(o.matrixWorld, [(i&1)?bb.max.x:bb.min.x, (i&2)?bb.max.y:bb.min.y, (i&4)?bb.max.z:bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * k);
      const mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * k);
      rows.push({ n: o.name, mat: (o.material && o.material.name) || '', mn, mx,
        s: [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]] });
    });
    return rows.map(r => [r.n.padEnd(22), r.mat.padEnd(9),
      'sz=' + r.s.map(x => x.toFixed(2)).join('x').padEnd(20),
      'box=' + [...r.mn, ...r.mx].map(x => x.toFixed(3)).join(',')].join(' '));
  });
  fs.writeFileSync(OUT, lines.join('\n') + '\n');
  console.log('rows', lines.length, '->', OUT);
  await b.close(); server.close();
})();
