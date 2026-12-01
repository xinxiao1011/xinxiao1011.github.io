// 俯视高度图：在给定 x/z 矩形上自上方垂直打射线，打印命中高度与零件名（ASCII 图）
// node probe_hmap.js X0 X1 Z0 Z1 [N] [YTOP]
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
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
const N = parseInt(process.argv[6] || '26');
const YTOP = parseFloat(process.argv[7] || '2.9');
(async () => {
  await new Promise(r => server.listen(9215, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9215/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 500));
  const res = await pg.evaluate(async (X0, X1, Z0, Z1, N, YTOP) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    const rc = new THREE.Raycaster();
    const skip = new Set([v.flowAction && v.flowAction.standIn, v.flowAction && v.flowAction.box].filter(Boolean));
    const grid = [];
    for (let j = 0; j < N; j++) {
      const row = [];
      const z = Z0 + (Z1 - Z0) * (j / (N - 1));
      for (let i = 0; i < N; i++) {
        const x = X0 + (X1 - X0) * (i / (N - 1));
        rc.set(new THREE.Vector3(x, YTOP, z), new THREE.Vector3(0, -1, 0));
        const hits = rc.intersectObjects(v.meshes, false).filter(h => !skip.has(h.object));
        row.push(hits.length ? { y: +hits[0].point.y.toFixed(3), n: hits[0].object.name } : null);
      }
      grid.push(row);
    }
    return { grid, N, X0, X1, Z0, Z1 };
  }, X0, X1, Z0, Z1, N, YTOP);

  const g = res.grid;
  if (process.env.NUM === '1') {
    // 数值模式：打印毫米整数（相对台面），无命中打 '···'
    console.log('      ' + Array.from({ length: res.N }, (_, i) => (res.X0 + (res.X1 - res.X0) * (i / (res.N - 1))).toFixed(2).slice(-3).padStart(4)).join(''));
    for (let j = 0; j < res.N; j++) {
      const z = (res.Z0 + (res.Z1 - res.Z0) * (j / (res.N - 1))).toFixed(3);
      const line = g[j].map(c => c ? String(Math.round(c.y * 1000)).padStart(4) : ' ···').join('');
      console.log('z' + z + line);
    }
    await b.close(); server.close();
    return;
  }
  // 高度直方图 → 字符
  const hs = g.flat().filter(Boolean).map(c => c.y);
  const ymin = Math.min(...hs), ymax = Math.max(...hs);
  const RAMP = ' .:-=+*#%@';
  const names = {};
  console.log(`x ${X0}~${X1}  z ${Z0}~${Z1}  y ${ymin}~${ymax}  (N=${N})  dx=${((X1 - X0) / (N - 1)).toFixed(3)} dz=${((Z1 - Z0) / (N - 1)).toFixed(3)}`);
  for (let j = 0; j < res.N; j++) {
    let line = '';
    for (let i = 0; i < res.N; i++) {
      const c = g[j][i];
      if (!c) { line += '_'; continue; }
      const t = ymax > ymin ? (c.y - ymin) / (ymax - ymin) : 1;
      line += RAMP[Math.round(t * (RAMP.length - 1))];
      names[line.length] = names[line.length];
    }
    const z = (res.Z0 + (res.Z1 - res.Z0) * (j / (res.N - 1))).toFixed(3);
    console.log('z=' + z + ' |' + line + '|');
  }
  // 采样点零件名分布
  const tally = {};
  for (const c of g.flat()) if (c) tally[c.n] = (tally[c.n] || 0) + 1;
  console.log('PARTS:', JSON.stringify(tally));
  await b.close(); server.close();
})();
