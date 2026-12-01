// 找“成对的竖直腿”：同尺寸、同高度、中心相距 0.06~0.30 的两件
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9111, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9111/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const res = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const xf = (m, p) => { const e = m.elements; return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12], e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13], e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]]; };
    const all = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox, mw = o.matrixWorld, pts = [];
      for (let i = 0; i < 8; i++) pts.push(xf(mw, [(i & 1) ? bb.max.x : bb.min.x, (i & 2) ? bb.max.y : bb.min.y, (i & 4) ? bb.max.z : bb.min.z]));
      const mn = [0,1,2].map(a => Math.min(...pts.map(p => p[a])) * k);
      const mx = [0,1,2].map(a => Math.max(...pts.map(p => p[a])) * k);
      all.push({ n: o.name, mat: o.material && o.material.name,
        sx: mx[0]-mn[0], sy: mx[1]-mn[1], sz: mx[2]-mn[2],
        cx: (mn[0]+mx[0])/2, cy: (mn[1]+mx[1])/2, cz: (mn[2]+mx[2])/2,
        y0: mn[1], y1: mx[1] });
    });
    // 竖直件：sy 明显大于另两维
    const legs = all.filter(r => r.sy > 0.10 && r.sy > 2.0 * Math.max(r.sx, r.sz) && r.y0 > 0.60);
    const pairs = [];
    for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++) {
      const a = legs[i], b2 = legs[j];
      const ds = Math.abs(a.sx-b2.sx) + Math.abs(a.sy-b2.sy) + Math.abs(a.sz-b2.sz);
      if (ds > 0.02) continue;
      if (Math.abs(a.y0-b2.y0) > 0.03) continue;
      const d = Math.hypot(a.cx-b2.cx, a.cz-b2.cz);
      if (d < 0.06 || d > 0.32) continue;
      // 附近必须还有“平板/横件”把两腿上部连起来
      const top = Math.max(a.y1, b2.y1);
      const mxc = [(a.cx+b2.cx)/2, top - 0.03, (a.cz+b2.cz)/2];
      const sp = all.filter(r => Math.abs(r.cy - mxc[1]) < 0.09 &&
        Math.hypot(r.cx-mxc[0], r.cz-mxc[2]) < Math.max(0.22, d*0.9) &&
        r.sy < 0.10 && Math.max(r.sx, r.sz) > 0.10);
      pairs.push({ a: a.n, b2: b2.n, d: +d.toFixed(3), sz: [a.sx,a.sy,a.sz].map(x=>+x.toFixed(3)), c: [a.cx,a.cy,a.cz].map(x=>+x.toFixed(3)), y0:+a.y0.toFixed(3), y1:+a.y1.toFixed(3), tops: sp.map(r=>r.n+'( '+[r.sx,r.sy,r.sz].map(x=>x.toFixed(2)).join('x')+' @'+[r.cx,r.cy,r.cz].map(x=>x.toFixed(2)).join(',')+' )') });
    }
    return { legs: legs.length, pairs };
  });
  console.log('竖直腿件数', res.legs);
  for (const p of res.pairs) console.log(p.a, '+', p.b2, 'd=' + p.d, 'size=' + p.sz.join('x'), 'c=' + p.c.join(','), 'y=' + p.y0 + '~' + p.y1, '\n    顶部件:', p.tops.join(' | ') || '(无)');
  await b.close(); server.close();
})();
