// 逐角度量：底座各高度带的最大半径（看底座到底是圆还是椭圆）+ yoke 外环下沿
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9197, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9197/index.html?v=' + Date.now(), { waitUntil: 'load' });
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
    const je = v.root.getObjectByName('RIG_J1').matrixWorld.elements;
    const jx = je[12], jz = je[14];
    const [bmn, bmx] = bbox(base);
    const topY = bmx[1];
    const cx = (bmn[0] + bmx[0]) / 2, cz = (bmn[2] + bmx[2]) / 2;
    R.topY = +topY.toFixed(4);

    // 顶盖边缘：y≈topY 的顶点半径（= 筒壁顶端半径）
    {
      const rs = [];
      eachPt(base, (x, y, z) => { if (y > topY - 0.0015) rs.push(Math.hypot(x - jx, z - jz)); });
      rs.sort((a, b) => a - b);
      R.rim = { n: rs.length, med: +(rs[rs.length >> 1] || 0).toFixed(4), min: +(rs[0] || 0).toFixed(4), max: +(rs[rs.length - 1] || 0).toFixed(4) };
      const rs2 = [];
      eachPt(base, (x, y, z) => { if (y > topY - 0.16 && y < topY - 0.02) rs2.push(Math.hypot(x - jx, z - jz)); });
      rs2.sort((a, b) => a - b);
      R.band = { n: rs2.length, p25: +(rs2[rs2.length >> 2] || 0).toFixed(4), med: +(rs2[rs2.length >> 1] || 0).toFixed(4), p75: +(rs2[(rs2.length * 3) >> 2] || 0).toFixed(4) };
    }

    // 底座：按高度带 × 角度 量最大半径（绕底座自身中心）
    const NA = 24;
    const bands = [-0.004, -0.012, -0.022, -0.034, -0.060, -0.100, -0.160, -0.240];
    R.baseBands = bands.map(dy => {
      const arr = new Array(NA).fill(0);
      eachPt(base, (x, y, z) => {
        if (y < topY + dy - 0.010 || y > topY + dy + 0.010) return;
        const r = Math.hypot(x - jx, z - jz);
        let k = Math.round(Math.atan2(z - jz, x - jx) / (Math.PI * 2) * NA) % NA; if (k < 0) k += NA;
        if (r > arr[k]) arr[k] = r;
      });
      return [Math.round(dy * 1000), arr.map(r => Math.round(r * 1000))];
    });

    // yoke：按角度量「外环（r>0.28）最低点」与「内圈（r<0.28）最低点」
    const lowOut = new Array(NA).fill(Infinity), lowIn = new Array(NA).fill(Infinity);
    const rOutMax = new Array(NA).fill(0);
    eachPt(yoke, (x, y, z) => {
      if (y > topY + 0.55 || y < topY - 0.45) return;
      const r = Math.hypot(x - jx, z - jz); if (r > 0.62) return;
      let k = Math.round(Math.atan2(z - jz, x - jx) / (Math.PI * 2) * NA) % NA; if (k < 0) k += NA;
      if (r > 0.28) { if (y < lowOut[k]) lowOut[k] = y; if (r > rOutMax[k]) rOutMax[k] = r; }
      else if (y < lowIn[k]) lowIn[k] = y;
    });
    R.yoke = lowOut.map((y, k) => [k * 15,
      Number.isFinite(y) ? Math.round((y - topY) * 1000) : null,
      Math.round(rOutMax[k] * 1000),
      Number.isFinite(lowIn[k]) ? Math.round((lowIn[k] - topY) * 1000) : null]);
    R.center = [+cx.toFixed(3), +cz.toFixed(3)];
    R.off = [+(jx - cx).toFixed(3), +(jz - cz).toFixed(3)];
    return R;
  });
  console.log('顶盖边缘', JSON.stringify(out.rim), '\n壁中位', JSON.stringify(out.band));
  console.log('topY', out.topY, '底座中心', JSON.stringify(out.center), 'J1偏心', JSON.stringify(out.off));
  console.log('\n底座 高度Δ(mm) : 24 个角度方向的最大半径(mm)');
  out.baseBands.forEach(([dy, arr]) => console.log(String(dy).padStart(5) + ' : ' + arr.join(' ')));
  console.log('\n角度° : 外环下沿Δy / 外环最大r / 内圈最低Δy');
  out.yoke.forEach(a => console.log(a.join(' : ')));
  await b.close(); server.close();
})();
