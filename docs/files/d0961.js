/**
 * 第 130 轮：用「实时相机」（不动机位）截画布 + 网格射线认件。
 *   node tools/qa/pick_live130.js shot                 → _scratch/round130/live.png
 *   node tools/qa/pick_live130.js grid X0 Y0 X1 Y1 [s] → 统计命中件名（画布像素）
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round130');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });
const PORT = 9546;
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
  const mode = process.argv[2] || 'shot';
  const args = process.argv.slice(3).map(Number);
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
  const rect = await pg.evaluate(() => {
    window.__twin.setAutoRotate(false);
    const r2 = window.__twin.renderer.domElement.getBoundingClientRect();
    return [Math.round(r2.left), Math.round(r2.top), Math.round(r2.width), Math.round(r2.height)];
  });
  fs.writeFileSync(path.join(OUT, 'live_rect.json'), JSON.stringify(rect));
  console.log('canvas rect', rect.join(','));

  if (mode === 'shot') {
    await pg.screenshot({ path: path.join(OUT, 'live.png'), clip: { x: rect[0], y: rect[1], width: rect[2], height: rect[3] } });
    console.log('saved live.png');
  } else {
    const [x0, y0, x1, y1, step = 2] = args;
    const out = await pg.evaluate((x0, y0, x1, y1, step, rect) => {
      const T = window.__THREE, v = window.__twin;
      const rc = new T.Raycaster();
      const W = rect[2], H = rect[3];
      const tally = new Map();
      for (let py = y0; py <= y1; py += step) {
        for (let px = x0; px <= x1; px += step) {
          const ndc = new T.Vector2((px / W) * 2 - 1, -(py / H) * 2 + 1);
          rc.setFromCamera(ndc, v.camera);
          const h = rc.intersectObject(v.root, true).find(x => x.object.visible && x.object.isMesh);
          if (!h) continue;
          const nm = h.object.name;
          const e = tally.get(nm) || { n: 0, y0: 9e9, y1: -9e9, pts: [] };
          e.n++;
          e.y0 = Math.min(e.y0, h.point.y); e.y1 = Math.max(e.y1, h.point.y);
          if (e.pts.length < 200) e.pts.push([+h.point.x.toFixed(3), +h.point.y.toFixed(3), +h.point.z.toFixed(3)]);
          tally.set(nm, e);
        }
      }
      return [...tally.entries()].sort((a, b) => b[1].n - a[1].n).map(([nm, e]) => {
        const xs = e.pts.map(p => p[0]), ys = e.pts.map(p => p[1]), zs = e.pts.map(p => p[2]);
        return {
          nm, n: e.n,
          hmm: [+((e.y1 - e.y0) * 419.1).toFixed(0)],
          box: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), Math.min(...zs), Math.max(...zs)].map(n => +n.toFixed(3)),
        };
      });
    }, x0, y0, x1, y1, step, rect);
    for (const r of out) console.log(String(r.n).padStart(5), r.nm.padEnd(18), 'h=' + r.hmm, JSON.stringify(r.box));
  }
  await b.close(); srv.close();
})();
