// 找"3 个以上同尺寸、沿一条线等距排列"的零件组（认三胞胎/多胞胎用）
// node triplets.js [tolerance=0.03]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const TOL = parseFloat(process.argv[2] || '0.03'), K = 2.3860247604939535;
(async () => {
  await new Promise(r => server.listen(9141, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 600, height: 480 });
  await pg.goto('http://127.0.0.1:9141/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const groups = await pg.evaluate((TOL) => {
    const THREE = window.__THREE_Q || null;
    const v = window.__twin; const L = [];
    const B = (o) => { const bb = new (o.position.constructor.prototype.constructor === Object ? Object : Object)(); };
    // 用 three 的矩阵手算包围盒
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(o.matrixWorld, [(i&1)?bb.max.x:bb.min.x, (i&2)?bb.max.y:bb.min.y, (i&4)?bb.max.z:bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a]))), mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])));
      L.push({ n: o.name, mat: o.material && o.material.name, mn, mx,
        s: [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]], c: [(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2] });
    });
    
    const out = [];
    for (const o of L) {
      const mn2 = o.s.slice().sort((a,b)=>a-b);
      if (mn2[0] < 0.09 && mn2[1] < 0.09 && mn2[2] > 0.12 && mn2[2] < 0.9 && o.c[1] > 0.6)
        out.push({ n: o.n, mat: o.mat, ax: o.s.indexOf(mn2[2]), s: o.s.map(x=>+x.toFixed(3)), c: o.c.map(x=>+x.toFixed(3)) });
    }
    return out;
  }, TOL);
  groups.sort((a,b)=>b.s[2]-a.s[2]);
  for (const g of groups) console.log(String(g.n).padEnd(16), 'ax='+'xyz'[g.ax], 'sz='+g.s.join('x').padEnd(24), 'c='+g.c.join(','), g.mat);
  console.log('groups', groups.length);
  await b.close(); server.close();
})();
