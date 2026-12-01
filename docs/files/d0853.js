// 找“板 + 两条腿”一体的件：底部 25% 高度的顶点在水平轴上呈双峰（中间空）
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
  await new Promise(r => setTimeout(r, 700));
  const res = await pg.evaluate(() => {
    const v = window.__twin, k = 1 / (v.normalizeScale || 1);
    const out = [];
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position;
      const n = pos.count;
      if (n < 60) return;
      const mw = o.matrixWorld.elements;
      const P = [];
      let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9, mxz = -1e9;
      const step = Math.max(1, Math.floor(n / 4000));
      for (let i = 0; i < n; i += step) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const wx = mw[0]*x + mw[4]*y + mw[8]*z + mw[12];
        const wy = mw[1]*x + mw[5]*y + mw[9]*z + mw[13];
        const wz = mw[2]*x + mw[6]*y + mw[10]*z + mw[14];
        P.push([wx, wy, wz]);
        if (wx<mnx)mnx=wx; if (wx>mxx)mxx=wx;
        if (wy<mny)mny=wy; if (wy>mxy)mxy=wy;
        if (wz<mnz)mnz=wz; if (wz>mxz)mxz=wz;
      }
      const w = mxx-mnx, h = mxy-mny, d = mxz-mnz;
      if (h < 0.09 || h < Math.max(w, d) * 1.05) return;   // 得是“竖的”
      if (mny < 0.60) return;                               // 在台面之上
      // 底部 25% 顶点，沿较宽的水平轴做直方图
      const axis = w >= d ? 0 : 2, lo = axis === 0 ? mnx : mnz, span = axis === 0 ? w : d;
      if (span < 0.05) return;
      const B = 20, hist = new Array(B).fill(0);
      let low = 0;
      for (const p of P) {
        if (p[1] > mny + h * 0.25) continue;
        low++;
        const i = Math.min(B - 1, Math.floor((p[axis] - lo) / span * B));
        hist[i]++;
      }
      if (low < 20) return;
      const midLo = Math.floor(B * 0.30), midHi = Math.ceil(B * 0.70);
      let midSum = 0, sideSum = 0;
      for (let i = 0; i < B; i++) { if (i >= midLo && i < midHi) midSum += hist[i]; else sideSum += hist[i]; }
      const midFrac = midSum / low;
      // 左右两侧都得有料
      let hasL = false, hasR = false;
      for (let i = 0; i < midLo; i++) if (hist[i] > low * 0.03) hasL = true;
      for (let i = midHi; i < B; i++) if (hist[i] > low * 0.03) hasR = true;
      if (!hasL || !hasR) return;
      if (midFrac > 0.22) return;
      out.push({ n: o.name, mat: o.material && o.material.name,
        size: [w, h, d].map(x => +(x * k).toFixed(3)),
        c: [((mnx+mxx)/2) * k, ((mny+mxy)/2) * k, ((mnz+mxz)/2) * k].map(x => +x.toFixed(3)),
        y0: +(mny * k).toFixed(3), midFrac: +(midFrac * 100).toFixed(1), verts: n });
    });
    return out.sort((a, b) => a.y0 - b.y0);
  });
  for (const r of res) console.log(r.n.padEnd(20), 'size=' + r.size.join('x').padEnd(20), 'c=' + r.c.join(','), 'y0=' + r.y0, 'mid=' + r.midFrac + '%', 'v=' + r.verts, r.mat || '');
  console.log('合计', res.length);
  await b.close(); server.close();
})();
