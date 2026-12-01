const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9720;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);
    const ray = new T.Raycaster();
    const hits = new Map();
    /* 从多个方向朝「腕部 ∩ 摄像头」那一小团打密集射线 */
    const tgt = new T.Vector3(1.03, 2.66, 0.76);
    const origins = [
      new T.Vector3(-0.2, 2.30, 0.10),   // 前下（-x,-z）
      new T.Vector3(0.30, 2.20, 1.55),   // +z 侧
      new T.Vector3(1.90, 2.40, 0.20),   // +x 侧
      new T.Vector3(0.30, 3.55, 0.25),   // 上方
    ];
    for (const o of origins) {
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
        const d = tgt.clone().sub(o).normalize();
        /* 小角度抖动，覆盖一片 */
        const p = tgt.clone().add(new T.Vector3(i * 0.012, j * 0.012, 0)).sub(o);
        ray.set(o, p.normalize()); ray.far = 6;
        for (const h of ray.intersectObject(v.scene, true)) {
          if (!h.object.visible) continue;
          const n = h.object.name || '(no name)';
          const rec = hits.get(n) || { name: n, cn: h.object.userData.cn || '', type: h.object.type, isBatch: !!h.object.userData.isBatch, n: 0, ymin: 9, ymax: -9, xmin: 9, xmax: -9 };
          rec.n++;
          rec.ymin = Math.min(rec.ymin, h.point.y); rec.ymax = Math.max(rec.ymax, h.point.y);
          rec.xmin = Math.min(rec.xmin, h.point.x); rec.xmax = Math.max(rec.xmax, h.point.x);
          hits.set(n, rec);
          break;    // 只取最近命中
        }
      }
    }
    return [...hits.values()].sort((p, q) => q.n - p.n).slice(0, 14);
  });
  out.forEach(r => console.log(`${r.name} | ${r.cn} | ${r.type}${r.isBatch ? ' BATCH' : ''} | 命中${r.n} | y ${r.ymin.toFixed(3)}~${r.ymax.toFixed(3)} x ${r.xmin.toFixed(3)}~${r.xmax.toFixed(3)}`));
  await b.close(); srv.close();
})();
