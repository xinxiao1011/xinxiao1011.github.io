// 在圆座上按极坐标打射线，找 4 个螺纹孔的角度/半径，并测中心孔径
// node probe_bolts.js CX CZ [Rlist] [YTOP]
const puppeteer = require('puppeteer-core'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const CX = parseFloat(process.argv[2] || '-0.6725');
const CZ = parseFloat(process.argv[3] || '0.867');
(async () => {
  await new Promise(r => server.listen(9251, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9251/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const out = await pg.evaluate(async (CX, CZ) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    if (v.dispenseValve) v.dispenseValve.group.visible = false;
    const rc = new THREE.Raycaster();
    const pick = h => !/^回旋式点胶阀/.test(h.object.name);
    const rows = [];
    for (const r of [0.030, 0.034, 0.038, 0.042, 0.046, 0.050]) {
      for (let a = 0; a < 360; a += 5) {
        const x = CX + Math.cos(a * Math.PI / 180) * r, z = CZ + Math.sin(a * Math.PI / 180) * r;
        rc.set(new THREE.Vector3(x, 2.6, z), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObjects(v.meshes, false).filter(pick)[0];
        if (h) rows.push({ r: +(r * 2.386).toFixed(1), a, y: +h.point.y.toFixed(3), n: h.object.name });
      }
    }
    return rows;
  }, CX, CZ);
  // 低洼点（孔）：y 明显低于 2.19 且高于 2.10
  const holes = out.filter(o => o.y < 2.185 && o.y > 2.09);
  console.log('凹陷采样（可能的螺纹孔）:');
  holes.forEach(h => console.log(`  r=${h.r}mm a=${h.a}° y=${h.y} ${h.n}`));
  // 按角度聚簇
  const byA = {};
  holes.forEach(h => { (byA[h.a] = byA[h.a] || []).push(h); });
  console.log('角度分布:', Object.keys(byA).map(Number).sort((a, b) => a - b).join(','));
  // 中心孔边界：沿角度 0 扫半径
  console.log('沿 +x 半径扫描:');
  await b.close(); server.close();
})();
