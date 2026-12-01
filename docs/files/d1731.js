/**
 * 第 136 轮：带「世界坐标投影标注」的俯视图 / 斜视图。
 * 不靠眼睛猜哪块是盒子 —— 直接把盒子的四角、两个定位块的内侧面投影成 DOM 方框画在截图上。
 *   红框 = 盒子足迹（x 0.35012~0.45988 / z 0.26312~0.37288）
 *   青线 = 右定位块内侧面 x = 0.46088
 *   黄线 = 后定位块内侧面 z = 0.37350
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9581;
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
const OUT = 'tools/qa/_scratch/round136';

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 900, deviceScaleFactor: 2 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.trigger();
    let n = 0;
    while (n < 6000 && !(fa.stage === 0 && fa.seg >= 14)) { fa.update(1 / 60); n++; }
    while (n < 9000 && !(fa.stage === 0 && fa.seg >= 18)) { fa.update(1 / 60); n++; }
    const cv = document.querySelector('canvas');
    document.querySelectorAll('body *').forEach(e => {
      if (e === cv || e.contains(cv)) return;
      e.style.visibility = 'hidden';
    });
    v.toggleLabels && v.toggleLabels(false);
    v.controls.minDistance = 0.03;
    v.controls.maxDistance = 60;
  });
  await new Promise(r => setTimeout(r, 400));

  const shots = [
    ['a_top.png', [0.4050, 2.470, 0.3183], [0.4050, 2.000, 0.3180], [0, 0, -1], true],
    ['a_iso.png', [0.4050 + 0.22, 2.33, 0.3180 + 0.26], [0.4050, 2.06, 0.3180], [0, 1, 0], false],
  ];

  for (const [name, p, t, up, annot] of shots) {
    const info = await pg.evaluate((p, t, up, annot) => {
      const v = window.__twin, T = window.__THREE;
      v.camera.up.set(up[0], up[1], up[2]);
      v.camera.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]);
      v.camera.lookAt(new T.Vector3(t[0], t[1], t[2]));
      v.controls.update();
      v.camera.updateMatrixWorld(true);

      document.querySelectorAll('.annot').forEach(e => e.remove());
      if (!annot) return null;
      const cv = document.querySelector('canvas');
      const r = cv.getBoundingClientRect();
      const toPx = (x, y, z) => {
        const q = new T.Vector3(x, y, z).project(v.camera);
        return [r.left + (q.x * 0.5 + 0.5) * r.width, r.top + (-q.y * 0.5 + 0.5) * r.height];
      };
      const mk = (x0, y0, x1, y1, color, w) => {
        const d = document.createElement('div');
        d.className = 'annot';
        d.style.cssText = `position:fixed;left:${Math.min(x0, x1)}px;top:${Math.min(y0, y1)}px;`
          + `width:${Math.abs(x1 - x0)}px;height:${Math.abs(y1 - y0)}px;`
          + `border:${w}px solid ${color};box-sizing:border-box;pointer-events:none;z-index:9999`;
        document.body.appendChild(d);
      };
      // 盒子足迹（画在盒底高度 2.010 上）
      const x0 = 0.40500 - 0.05488, x1 = 0.40500 + 0.05488;
      const z0 = 0.31800 - 0.05499, z1 = 0.31800 + 0.05499;
      const c = [toPx(x0, 2.0105, z0), toPx(x1, 2.0105, z0), toPx(x1, 2.0105, z1), toPx(x0, 2.0105, z1)];
      const xs = c.map(q => q[0]), ys = c.map(q => q[1]);
      mk(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), '#ff2d55', 3);
      // 右块内侧面 x = 0.46088（z 0.2895~0.3510）
      const rA = toPx(0.46088, 2.0577, 0.2895), rB = toPx(0.46088, 2.0577, 0.3510);
      mk(rA[0] - 1, rA[1] - 1, rB[0] + 1, rB[1] + 1, '#22d3ee', 4);
      // 后块内侧面 z = 0.3735（x 0.3655~0.4540）
      const bA = toPx(0.3655, 2.0577, 0.37350), bB = toPx(0.4540, 2.0577, 0.37350);
      mk(bA[0] - 1, bA[1] - 1, bB[0] + 1, bB[1] + 1, '#fbbf24', 4);
      // 盒子 footprint 的像素尺寸，用来判断标注是否合理
      return { canvasRect: [r.left, r.top, r.width, r.height], boxPx: [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)] };
    }, p, t, up, annot);
    await new Promise(r => setTimeout(r, 450));
    await pg.screenshot({ path: path.join(OUT, name) });
    console.log('saved', name, JSON.stringify(info));
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
