// 复现 #buildNeck 的扫描：打印每 10° 的裙边最低点与下探量
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9193, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9193/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin; v.root.updateMatrixWorld(true);
    const yoke = v.root.getObjectByName('机械臂_大臂02');
    const base = v.root.getObjectByName('工作台_工装04');
    const je = v.root.getObjectByName('RIG_J1').matrixWorld.elements;
    const jx = je[12], jz = je[14];
    let topY = -Infinity;
    base.traverse(m => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      const p = m.geometry.attributes.position, e = m.matrixWorld.elements;
      for (let i = 0; i < p.count; i++) {
        const y = e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13];
        if (y > topY) topY = y;
      }
    });
    const NA = 180
    const low = new Float64Array(NA).fill(Infinity);
    const rec = [];
    yoke.traverse(m => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      const p = m.geometry.attributes.position, e = m.matrixWorld.elements;
      for (let i = 0; i < p.count; i++) {
        const x = e[0] * p.getX(i) + e[4] * p.getY(i) + e[8] * p.getZ(i) + e[12];
        const y = e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13];
        const z = e[2] * p.getX(i) + e[6] * p.getY(i) + e[10] * p.getZ(i) + e[14];
        if (y > topY + 0.30) continue;
        const r = Math.hypot(x - jx, z - jz);
        if (r < 0.30 || r > 0.55) continue;
        let k = Math.round(Math.atan2(z - jz, x - jx) / (Math.PI * 2) * NA) % NA; if (k < 0) k += NA;
        if (y < low[k]) low[k] = y;
        if (rec.length < 400000) rec.push([k, r, y]);
      }
    });
    const arr = [];
    for (let k = 0; k < NA; k += 10) arr.push([k * 2, low[k] < Infinity ? Math.round((low[k] - topY) * 1000) : null]);
    // 半径分布
    const rs = rec.map(a => a[1]).sort((a, b) => a - b);
    return { topY: +topY.toFixed(3), n: rec.length, arr, rq: [0, 25, 50, 75, 100].map(p => +rs[Math.min(rs.length - 1, Math.floor(p / 100 * rs.length))].toFixed(3)) };
  });
  console.log('topY', out.topY, 'n', out.n, 'r 分位', JSON.stringify(out.rq));
  console.log('角度° : 裙边最低 Δy(mm)');
  out.arr.forEach(a => console.log(String(a[0]).padStart(5) + ' : ' + a[1]));
  await b.close(); server.close();
})();
