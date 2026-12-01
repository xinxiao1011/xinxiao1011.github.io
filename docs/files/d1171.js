// 量底座顶面轮廓（逐高度最大半径）+ yoke 底板逐角度下沿 + J1 轴心（纯手算，不依赖全局 THREE）
// node probe_neck.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9196, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9196/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const out = await pg.evaluate(() => {
    const v = window.__twin, R = {};
    v.root.updateMatrixWorld(true);
    const xf = (e, x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
    const eachPt = (obj, fn) => { obj.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
      const p = o.geometry.attributes.position, e = o.matrixWorld.elements;
      for (let i = 0; i < p.count; i++) { const w = xf(e, p.getX(i), p.getY(i), p.getZ(i)); fn(w[0], w[1], w[2]); }
    }); };
    const bbox = obj => { let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      eachPt(obj, (x, y, z) => { mn[0] = Math.min(mn[0], x); mn[1] = Math.min(mn[1], y); mn[2] = Math.min(mn[2], z); mx[0] = Math.max(mx[0], x); mx[1] = Math.max(mx[1], y); mx[2] = Math.max(mx[2], z); });
      return [mn, mx]; };

    const base = v.root.getObjectByName('工作台_工装04');
    const yoke = v.root.getObjectByName('机械臂_大臂02');
    const j1 = v.root.getObjectByName('RIG_J1');
    const je = j1.matrixWorld.elements; R.j1 = [+je[12].toFixed(4), +je[13].toFixed(4), +je[14].toFixed(4)];
    const jx = je[12], jz = je[14];
    const [bmn, bmx] = bbox(base);
    R.base = { mn: bmn.map(x => +x.toFixed(4)), mx: bmx.map(x => +x.toFixed(4)) };
    const cx = (bmn[0] + bmx[0]) / 2, cz = (bmn[2] + bmx[2]) / 2, topY = bmx[1], botY = bmn[1];
    R.baseC = [+cx.toFixed(4), +cz.toFixed(4)];
    R.off = [+(jx - cx).toFixed(4), +(jz - cz).toFixed(4)];   // J1 相对底座中心偏心

    const H = 60, bins = new Array(H).fill(0);
    eachPt(base, (x, y, z) => { const t = (y - botY) / (topY - botY); if (t < 0 || t > 1) return;
      const k = Math.min(H - 1, Math.floor(t * H)); const r = Math.hypot(x - cx, z - cz); if (r > bins[k]) bins[k] = r; });
    R.baseProfile = bins.map((r, i) => [Math.round(botY * 1000 + (i + 0.5) * (topY - botY) * 1000 / H), Math.round(r * 1000)]);

    const [ymn, ymx] = bbox(yoke);
    R.yoke = { mn: ymn.map(x => +x.toFixed(4)), mx: ymx.map(x => +x.toFixed(4)) };
    const N = 24, lowY = new Array(N).fill(Infinity), lowR = new Array(N).fill(0), maxR = new Array(N).fill(0);
    eachPt(yoke, (x, y, z) => { const r = Math.hypot(x - jx, z - jz); if (r > 0.62) return;
      const a = Math.atan2(z - jz, x - jx) / (Math.PI * 2);
      const k = ((Math.round(a * N) % N) + N) % N;
      if (r > maxR[k]) maxR[k] = r;
      if (y < topY + 0.32 && y > topY - 0.40) { if (y < lowY[k]) { lowY[k] = y; lowR[k] = r; } } });
    R.yokeRim = lowY.map((y, k) => [k * 15, Number.isFinite(y) ? Math.round((y - topY) * 1000) : null, Math.round(lowR[k] * 1000), Math.round(maxR[k] * 1000)]);

    const nk = v.root.getObjectByName('NECK_FIX');
    if (nk) { const [a, c] = bbox(nk); R.neck = { mn: a.map(x => +x.toFixed(4)), mx: c.map(x => +x.toFixed(4)) }; }

    R.near = [];
    v.root.traverse(o => { if (!o.isMesh || o.userData.isBatch || !o.name || o === nk) return;
      const [a, c] = bbox(o); const cc = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
      const r = Math.hypot(cc[0] - jx, cc[2] - jz);
      if (r < 0.8 && cc[1] > topY - 0.7 && cc[1] < topY + 1.0) R.near.push([o.name, +r.toFixed(3), +cc[1].toFixed(3), Math.round((c[1] - a[1]) * 1000)]); });
    return R;
  });
  console.log('J1 轴心', JSON.stringify(out.j1), '偏心', JSON.stringify(out.off));
  console.log('底座 bbox', JSON.stringify(out.base), 'center', JSON.stringify(out.baseC));
  console.log('yoke bbox', JSON.stringify(out.yoke));
  console.log('NECK_FIX', JSON.stringify(out.neck));
  console.log('\n底座剖面（y_mm : r_mm）');
  console.log(out.baseProfile.map(([y, r]) => y + ':' + r).join('  '));
  console.log('\n角度° : yoke下沿Δy_mm / 下沿半径 / 该角最大半径');
  console.log(out.yokeRim.map(a => a.join(':')).join('  '));
  console.log('\n邻近件 [name, 距J1轴心, 中心y, 高mm]');
  console.log(JSON.stringify(out.near));
  await b.close(); server.close();
})();
