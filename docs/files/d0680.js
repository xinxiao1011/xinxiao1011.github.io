// 找"6 个同款小件按 2x3 排列"的组（芯片台一类托板上的定位块）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9112, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9112/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const res = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const items = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry || o.name.startsWith('BATCH')) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, mw = o.matrixWorld, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(mw, [(i&1)?bb.max.x:bb.min.x, (i&2)?bb.max.y:bb.min.y, (i&4)?bb.max.z:bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * k);
      const mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * k);
      items.push({ n: o.name, mn, mx, c: [0,1,2].map(a => (mn[a]+mx[a])/2), s: [0,1,2].map(a => mx[a]-mn[a]), mat: o.material && o.material.name });
    });
    // 按尺寸分桶（取整到 1 cm，抗噪）
    const groups = new Map();
    for (const it of items) {
      if (it.s[1] > 0.06 || Math.max(it.s[0], it.s[2]) > 0.16) continue;   // 小件
      const key = it.s.map(x => Math.round(x * 100)).join('_');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(it);
    }
    const out = [];
    for (const [key, arr] of groups) {
      if (arr.length < 4) continue;
      out.push({ size: key, n: arr.length, mat: arr[0].mat,
        names: arr.map(o => o.n + ' @' + o.c.map(x => x.toFixed(2)).join(',') + ' s' + o.s.map(x => x.toFixed(3)).join('x')) });
    }
    return out.sort((a, b) => b.n - a.n);
  });
  for (const r of res) console.log(r.n + '件', 'size=' + r.size, r.mat, '\n   ', r.names.join('\n    '));
  await b.close(); server.close();
})();
