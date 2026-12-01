/**
 * 第 136 轮：对「固定台」工作台_工装45 做向下射线扫描，输出高度场 ASCII 图 + 特征台阶。
 * 目的：找出盒子的落位凹坑（平面区域、四壁、开口尺寸）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9542;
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
    const o45 = v.root.getObjectByName('工作台_工装45');
    const bb = new T.Box3().setFromObject(o45);
    const rc = new T.Raycaster();
    rc.far = 3;
    const down = new T.Vector3(0, -1, 0);
    const targets = [];
    v.root.traverse(t => { if (t.isMesh && t.visible) targets.push(t); });
    const hitAt = (x, z) => {
      rc.set(new T.Vector3(x, bb.max.y + 0.15, z), down);
      const hs = rc.intersectObjects(targets, true);
      return hs.length ? hs[0].point.y : null;
    };
    // 网格：8 mm
    const STEP = 0.008;
    const xs = [], zs = [];
    for (let x = bb.min.x; x <= bb.max.x + 1e-9; x += STEP) xs.push(+x.toFixed(4));
    for (let z = bb.min.z; z <= bb.max.z + 1e-9; z += STEP) zs.push(+z.toFixed(4));
    const grid = [];
    for (let zi = 0; zi < zs.length; zi++) {
      const row = [];
      for (let xi = 0; xi < xs.length; xi++) row.push(hitAt(xs[xi], zs[zi]));
      grid.push(row);
    }
    // 高度量化成字符：每 5 mm 一档
    const levels = {};
    const chars = ' .:-=+*#%@';
    const quant = y => y == null ? ' ' : (() => {
      const q = Math.round((y - 1.95) / 0.005);
      return chars[Math.max(0, Math.min(chars.length - 1, q))];
    })();
    const lines = grid.map((row, zi) => String(zs[zi].toFixed(3)).padStart(7) + ' ' + row.map(quant).join(''));
    return {
      bb: { min: [bb.min.x, bb.min.y, bb.min.z].map(n => +n.toFixed(4)), max: [bb.max.x, bb.max.y, bb.max.z].map(n => +n.toFixed(4)) },
      xs0: xs[0], zs0: zs[0], STEP, nx: xs.length, nz: zs.length,
      header: 'x from ' + xs[0] + ' step ' + STEP,
      lines,
      // 直方图：统计各高度出现次数
      hist: (() => {
        const m = {};
        for (const row of grid) for (const y of row) {
          if (y == null) continue;
          const k = (Math.round(y * 1000) / 1000).toFixed(3);
          m[k] = (m[k] || 0) + 1;
        }
        return Object.entries(m).sort((a, b2) => b2[1] - a[1]).slice(0, 24);
      })(),
    };
  });
  fs.writeFileSync('tools/qa/_scratch/round136/hmap.txt', res.header + '\n' + res.lines.join('\n'));
  console.log(JSON.stringify({ bb: res.bb, nx: res.nx, nz: res.nz, xs0: res.xs0, zs0: res.zs0, hist: res.hist }, null, 1));
  console.log(res.lines.join('\n'));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
