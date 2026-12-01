// 座面数值网格：输出每个采样点的「最高面 y」（隐藏点胶阀），用来看孔位/孔径/孔深
// node probe_pad.js X0 X1 Z0 Z1 N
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
const [X0, X1, Z0, Z1] = process.argv.slice(2, 6).map(Number);
const N = parseInt(process.argv[6] || '25');
(async () => {
  await new Promise(r => server.listen(9253, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9253/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const res = await pg.evaluate(async (X0, X1, Z0, Z1, N) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    if (v.dispenseValve) v.dispenseValve.group.visible = false;
    const rc = new THREE.Raycaster();
    const pick = h => !/^回旋式点胶阀/.test(h.object.name);
    const rows = [];
    for (let j = 0; j < N; j++) {
      const z = Z0 + (Z1 - Z0) * (j / (N - 1));
      const row = [];
      for (let i = 0; i < N; i++) {
        const x = X0 + (X1 - X0) * (i / (N - 1));
        rc.set(new THREE.Vector3(x, 2.6, z), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObjects(v.meshes, false).filter(pick)[0];
        row.push({ x, z, y: h ? +h.point.y.toFixed(3) : null });
      }
      rows.push(row);
    }
    return { rows, N, X0, X1, Z0, Z1 };
  }, X0, X1, Z0, Z1, N);
  const g = res.rows;
  const mm = s => Math.round(s / 0.002386);         // scene → mm
  console.log('x(mm):', g[0].map(c => String(mm(c.x - g[0][0].x)).padStart(4)).join(''));
  g.forEach((row, j) => {
    const zmm = mm(row[0].z - g[0][0].z);
    console.log(('z' + String(zmm).padStart(3)).slice(-4) + ' |' + row.map(c => {
      if (c.y === null) return '   .';
      const d = mm(c.y - 2.12);                      // 相对台面 2.120 的毫米高
      return String(d).padStart(4);
    }).join(''));
  });
  await b.close(); server.close();
})();
