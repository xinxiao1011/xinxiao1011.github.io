// 拟合座孔：在区域内按 1mm 网格打射线，取孔底（y≈2.120）采样点的质心与半径
// node probe_bore.js [X0 X1 Z0 Z1]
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
const a = process.argv.slice(2).map(Number);
const [X0, X1, Z0, Z1] = a.length >= 4 ? a : [-0.80, -0.58, 0.78, 0.95];
(async () => {
  await new Promise(r => server.listen(9257, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9257/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const res = await pg.evaluate(async (X0, X1, Z0, Z1) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    if (v.dispenseValve) v.dispenseValve.group.visible = false;
    const rc = new THREE.Raycaster();
    const pick = h => !/^回旋式点胶阀/.test(h.object.name);
    const pts = [], rim = [];
    const step = 0.002386;            // 1 mm
    for (let x = X0; x <= X1; x += step) {
      for (let z = Z0; z <= Z1; z += step) {
        rc.set(new THREE.Vector3(x, 2.5, z), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObjects(v.meshes, false).filter(pick)[0];
        if (!h) continue;
        if (h.point.y < 2.125 && h.point.y > 2.115) pts.push([x, z]);
        else if (h.point.y > 2.19) rim.push([x, z, h.point.y]);
      }
    }
    const stat = arr => {
      if (!arr.length) return null;
      let sx = 0, sz = 0, minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
      arr.forEach(([x, z]) => { sx += x; sz += z; minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); });
      return { n: arr.length, cx: sx / arr.length, cz: sz / arr.length, minx, maxx, minz, maxz };
    };
    return { bore: stat(pts), pad: stat(rim) };
  }, X0, X1, Z0, Z1);
  const r3 = x => Math.round(x * 1e4) / 1e4;
  const mmv = s => Math.round(s / 0.002386);
  if (res.bore) {
    const b = res.bore;
    console.log(`孔: 质心 (${r3(b.cx)}, ${r3(b.cz)})  x 范围 ${r3(b.minx)}~${r3(b.maxx)} (${mmv(b.maxx - b.minx)}mm)  z 范围 ${r3(b.minz)}~${r3(b.maxz)} (${mmv(b.maxz - b.minz)}mm)  n=${b.n}`);
  }
  if (res.pad) {
    const p = res.pad;
    console.log(`座面: x ${r3(p.minx)}~${r3(p.maxx)} (${mmv(p.maxx - p.minx)}mm)  z ${r3(p.minz)}~${r3(p.maxz)} (${mmv(p.maxz - p.minz)}mm)  n=${p.n}`);
  }
  await b.close(); server.close();
})();
