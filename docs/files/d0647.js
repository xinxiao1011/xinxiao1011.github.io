// 找出「被座面(2.199)完全包围的浅坑」—— 即法兰座的中心孔，输出其中心与直径
// node find_bore.js [X0 X1 Z0 Z1]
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
const [X0, X1, Z0, Z1] = a.length >= 4 ? a : [-0.95, -0.05, 0.62, 1.10];
(async () => {
  await new Promise(r => server.listen(9265, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:9265/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));
  const res = await pg.evaluate(async (X0, X1, Z0, Z1) => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin;
    if (v.dispenseValve) v.dispenseValve.group.visible = false;
    const rc = new THREE.Raycaster();
    const pick = h => !/^回旋式点胶阀/.test(h.object.name);
    const step = 0.002386;   // 1 mm
    const NX = Math.round((X1 - X0) / step) + 1, NZ = Math.round((Z1 - Z0) / step) + 1;
    const grid = new Float32Array(NX * NZ).fill(-9);
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) {
        const x = X0 + i * step, z = Z0 + j * step;
        rc.set(new THREE.Vector3(x, 2.6, z), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObjects(v.meshes, false).filter(pick)[0];
        grid[j * NX + i] = h ? h.point.y : -9;
      }
    }
    // 洪水填充：floor 单元格（2.113~2.128）
    const seen = new Uint8Array(NX * NZ);
    const comps = [];
    for (let k = 0; k < NX * NZ; k++) {
      const y = grid[k];
      if (seen[k] || !(y > 2.113 && y < 2.128)) continue;
      const stack = [k]; seen[k] = 1;
      const cells = [];
      let rimTouch = false;
      while (stack.length) {
        const c = stack.pop(); const ci = c % NX, cj = (c / NX) | 0;
        cells.push([ci, cj]);
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = ci + di, nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) { rimTouch = true; continue; }  // 触到边界 → 不是封闭坑
          const nk = nj * NX + ni;
          const ny = grid[nk];
          if (ny > 2.19) { rimTouch = true; continue; }        // 邻接座面
          if (!seen[nk] && ny > 2.113 && ny < 2.128) { seen[nk] = 1; stack.push(nk); }
        }
      }
      comps.push({ cells, rimTouch, size: cells.length });
    }
    const out = comps.filter(c => c.size > 40).map(c => {
      let sx = 0, sz = 0, minx = 9, maxx = -9, minz = 9, maxz = -9;
      c.cells.forEach(([i, j]) => {
        const x = X0 + i * step, z = Z0 + j * step;
        sx += x; sz += z; minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z);
      });
      return {
        n: c.size, closed: !c.rimTouch,
        cx: +(sx / c.size).toFixed(4), cz: +(sz / c.size).toFixed(4),
        dx: +(maxx - minx).toFixed(4), dz: +(maxz - minz).toFixed(4),
      };
    });
    return out;
  }, X0, X1, Z0, Z1);
  const mm = s => Math.round(s / 0.002386);
  res.forEach(c => console.log(`坑: 中心 (${c.cx}, ${c.cz})  ${mm(c.dx)}×${mm(c.dz)} mm  封闭=${c.closed}  n=${c.n}`));
  await b.close(); server.close();
})();
