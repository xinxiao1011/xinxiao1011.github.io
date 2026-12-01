// 在指定 (x,z) 竖直打射线，列出**全部**交点（分层），用于认孔径/孔深/底下结构
// node probe_column.js X Z [N]  —— N = 以 1mm 为步长扫一条水平线（沿 x）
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
const X = parseFloat(process.argv[2] || '-0.684');
const Z = parseFloat(process.argv[3] || '0.867');
(async () => {
  await new Promise(r => server.listen(9249, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9249/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const res = await pg.evaluate(async (X, Z) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    if (v.dispenseValve) v.dispenseValve.group.visible = false;
    const rc = new THREE.Raycaster();
    const pick = h => !/^回旋式点胶阀/.test(h.object.name);
    // 竖直分层
    rc.set(new THREE.Vector3(X, 3.2, Z), new THREE.Vector3(0, -1, 0));
    const col = rc.intersectObjects(v.meshes, false).filter(pick)
      .map(h => `${h.point.y.toFixed(4)} ${h.object.name}`);
    // 水平扫（沿 x，1mm 步长）取最高面，找孔径边界
    const sweep = [];
    for (let i = 0; i <= 70; i++) {
      const x = -0.735 + i * 0.001;
      rc.set(new THREE.Vector3(x, 3.2, Z), new THREE.Vector3(0, -1, 0));
      const h = rc.intersectObjects(v.meshes, false).filter(pick)[0];
      sweep.push(`${x.toFixed(3)}:${h ? h.point.y.toFixed(3) : '-'}`);
    }
    return { col, sweep };
  }, X, Z);
  console.log('竖直分层 @', X, Z);
  res.col.forEach(l => console.log('  ', l));
  console.log('沿 x 扫（1mm）：');
  console.log(res.sweep.join(' '));
  await b.close(); server.close();
})();
