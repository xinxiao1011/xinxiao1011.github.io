// 导出本地几何尺寸 + 世界 AABB，用来找"被旋转过的板件"（本地薄、世界变胖）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9182, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 600, height: 480 });
  await pg.goto('http://127.0.0.1:9182/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const lines = await pg.evaluate(() => {
    const v = window.__twin; const K = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const rows = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(o.matrixWorld, [(i&1)?bb.max.x:bb.min.x, (i&2)?bb.max.y:bb.min.y, (i&4)?bb.max.z:bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * K);
      const mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * K);
      // 世界缩放（含 root 缩放）近似 = 各轴基向量长度
      const e = o.matrixWorld.elements;
      const sx = Math.hypot(e[0],e[1],e[2])*K, sy = Math.hypot(e[4],e[5],e[6])*K, sz = Math.hypot(e[8],e[9],e[10])*K;
      const L = [(bb.max.x-bb.min.x)*sx, (bb.max.y-bb.min.y)*sy, (bb.max.z-bb.min.z)*sz].sort((a,b)=>a-b);
      rows.push({ n: o.name, mat: (o.material && o.material.name) || '', L,
        W: [mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]], mn, c: [(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2] });
    });
    return rows.map(r => [r.n.padEnd(22), r.mat.padEnd(9),
      'L=' + r.L.map(x=>x.toFixed(2)).join('x').padEnd(20),
      'W=' + r.W.map(x=>x.toFixed(2)).join('x').padEnd(20),
      'c=' + r.c.map(x=>x.toFixed(2)).join(',').padEnd(20),
      'y=' + r.mn[1].toFixed(2) + '~' + (r.mn[1]+r.W[1]).toFixed(2)].join(' '));
  });
  fs.writeFileSync('_checks/dump2.txt', lines.join('\n') + '\n');
  console.log('rows', lines.length);
  await b.close(); server.close();
})();
