// 统计 BATCH 合批网格里，落在「盒台第二/第三格盒体范围」的三角形，判断原模型是否自带盒子
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});

(async () => {
  await new Promise(r => server.listen(9240, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9240/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 600));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    const CELLS = [
      ['第三格', -0.0802], ['第二格', 0.1107], ['第一格', 0.3004],
    ];
    const res = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const geo = o.geometry;
      const pos = geo.attributes.position;
      if (!pos) return;
      const idx = geo.index ? geo.index.array : null;
      const triCount = (idx ? idx.length : pos.count) / 3;
      o.updateMatrixWorld(true);
      const m = o.matrixWorld;
      const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
      const stats = CELLS.map(() => ({ n: 0, ymin: Infinity, ymax: -Infinity }));

      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx[t * 3] : t * 3, i1 = idx ? idx[t * 3 + 1] : t * 3 + 1, i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
        va.fromBufferAttribute(pos, i0).applyMatrix4(m);
        vb.fromBufferAttribute(pos, i1).applyMatrix4(m);
        vc.fromBufferAttribute(pos, i2).applyMatrix4(m);
        const cy = (va.y + vb.y + vc.y) / 3;
        if (cy < 2.0 || cy > 2.35) continue;
        const cx = (va.x + vb.x + vc.x) / 3;
        const cz = (va.z + vb.z + vc.z) / 3;
        if (cz < -1.34 || cz > -1.13) continue;
        for (let k = 0; k < 3; k++) {
          const [nm, tx] = CELLS[k];
          if (Math.abs(cx - tx) > 0.075) continue;
          const s = stats[k];
          s.n++;
          const ymin = Math.min(va.y, vb.y, vc.y), ymax = Math.max(va.y, vb.y, vc.y);
          if (ymin < s.ymin) s.ymin = ymin;
          if (ymax > s.ymax) s.ymax = ymax;
        }
      }
      for (let k = 0; k < 3; k++) {
        const s = stats[k];
        if (s.n) res.push(`${o.name} 在 ${CELLS[k][0]} 范围：${s.n} 个三角形，y[${s.ymin.toFixed(4)}, ${s.ymax.toFixed(4)}]`);
      }
    });
    return res;
  });
  console.log(out.join('\n') || '(无)');
  await b.close(); server.close();
})();
