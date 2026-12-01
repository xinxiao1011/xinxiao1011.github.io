/**
 * 第 136 轮：只对**可见** mesh 做向下射线，输出固定台区域的高度场 + 命中件名统计。
 * （工装45 的 visible = false，是隐藏的参照件，不能用来判定画面上的板面。）
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9544;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const vis = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
    const targets = [];
    v.root.traverse(t => { if (t.isMesh && vis(t)) targets.push(t); });
    const rc = new T.Raycaster(); rc.far = 4;
    const down = new T.Vector3(0, -1, 0);
    const hitAt = (x, z) => {
      rc.set(new T.Vector3(x, 2.60, z), down);
      const hs = rc.intersectObjects(targets, false);
      return hs.length ? { y: hs[0].point.y, n: hs[0].object.name } : null;
    };
    const STEP = 0.006;
    const x0 = 0.20, x1 = 0.63, z0 = -0.27, z1 = 0.51;
    const lines = [], names = {}, flat = [];
    for (let z = z0; z <= z1 + 1e-9; z += STEP) {
      let line = String(z.toFixed(3)).padStart(7) + ' ';
      for (let x = x0; x <= x1 + 1e-9; x += STEP) {
        const h = hitAt(x, z);
        if (!h) { line += ' '; continue; }
        // 2.010 = '@'；每 6 mm 一档往下
        const q = Math.round((h.y - 1.90) / 0.006);
        const chars = ' .,:;ox%#@';
        line += chars[Math.max(0, Math.min(chars.length - 1, q))];
        names[h.n] = (names[h.n] || 0) + 1;
        if (h.n === '工作台_工装45' || /台面|固定/.test(h.n)) flat.push([+x.toFixed(3), +z.toFixed(3), +h.y.toFixed(4), h.n]);
      }
      lines.push(line);
    }
    return { lines, names: Object.entries(names).sort((a, b2) => b2[1] - a[1]).slice(0, 15), step: STEP, x0, z0, total: targets.length };
  });
  fs.writeFileSync('tools/qa/_scratch/round136/hmap_vis.txt', res.lines.join('\n'));
  console.log(JSON.stringify({ names: res.names, step: res.step, x0: res.x0, z0: res.z0, meshes: res.total }, null, 1));
  console.log(res.lines.join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
