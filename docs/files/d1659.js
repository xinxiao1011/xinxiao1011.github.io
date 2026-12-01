/**
 * 第 130 轮：实时机位网格射线认件（调试版，已验证可用）。
 *   node tools/qa/scan_part130.js X0 Y0 X1 Y1 STEP
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9548;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  const [x0, y0, x1, y1, step = 3] = process.argv.slice(2).map(Number);
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1200 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=${Date.now()}`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));
  const o = await pg.evaluate((x0, y0, x1, y1, step) => {
    const T = window.__THREE, v = window.__twin;
    const r2 = v.renderer.domElement.getBoundingClientRect();
    const W = r2.width, H = r2.height;
    const rc = new T.Raycaster();
    const tally = new Map();
    let rays = 0;
    for (let py = y0; py <= y1; py += step) {
      for (let px = x0; px <= x1; px += step) {
        rays++;
        const ndc = new T.Vector2((px / W) * 2 - 1, -(py / H) * 2 + 1);
        rc.setFromCamera(ndc, v.camera);
        const hs = rc.intersectObject(v.root, true);
        const vis = (ob) => { let o2 = ob; while (o2) { if (o2.visible === false) return false; o2 = o2.parent; } return true; };
        const h = hs.find(x => x.object.isMesh && vis(x.object));
        if (!h) continue;
        const nm = h.object.name;
        const e = tally.get(nm) || { n: 0, pts: [] };
        e.n++;
        if (e.pts.length < 400) e.pts.push([+h.point.x.toFixed(3), +h.point.y.toFixed(3), +h.point.z.toFixed(3)]);
        tally.set(nm, e);
      }
    }
    const rows = [...tally.entries()].sort((a, b) => b[1].n - a[1].n).map(([nm, e]) => {
      const xs = e.pts.map(p => p[0]), ys = e.pts.map(p => p[1]), zs = e.pts.map(p => p[2]);
      return {
        nm, n: e.n,
        x: [+Math.min(...xs).toFixed(2), +Math.max(...xs).toFixed(2)],
        y: [+Math.min(...ys).toFixed(2), +Math.max(...ys).toFixed(2)],
        z: [+Math.min(...zs).toFixed(2), +Math.max(...zs).toFixed(2)],
      };
    });
    return { rect: [W, H], rays, rows };
  }, x0, y0, x1, y1, step);
  console.log('canvas', o.rect.join('x'), 'rays', o.rays, 'names', o.rows.length);
  for (const r of o.rows) console.log(String(r.n).padStart(5), r.nm.padEnd(18), 'x', r.x.join('~'), 'y', r.y.join('~'), 'z', r.z.join('~'));
  await b.close(); srv.close();
})();
