/**
 * 第 129 轮出图 / 验收：工作台是否居中且整台可见。
 *   · narrow715：模拟用户那种「没有侧栏、画布 715×1024」的窗口（把两侧面板 display:none），
 *     再调 resetView，量包围盒 8 角点的 NDC 范围（|x|,|y| ≤ 0.90 即整台在画面里）。
 *   · wide1600：常规 16:9 桌面窗口，同样量一遍。
 *   另外记录 resetView 前后 idleJ1 —— 必须一致（重置只动相机，不碰机械臂）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round129');
const PORT = 9533;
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

const MEASURE = () => {
  const T = window.__THREE, v = window.__twin;
  const box = new T.Box3(), tmp = new T.Box3();
  v.root.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.visible) return;
    if (!/^工作台/.test(o.name || '')) return;
    box.union(tmp.setFromObject(o));
  });
  const c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3());
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < 8; i++) {
    const p = new T.Vector3(c.x + (i & 1 ? s.x / 2 : -s.x / 2), c.y + (i & 2 ? s.y / 2 : -s.y / 2), c.z + (i & 4 ? s.z / 2 : -s.z / 2)).project(v.camera);
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  return {
    aspect: +v.camera.aspect.toFixed(4),
    dist: +v.camera.position.distanceTo(v.controls.target).toFixed(3),
    centerX: +(((x0 + x1) / 2)).toFixed(4),        // 0 = 水平居中
    centerY: +(((y0 + y1) / 2)).toFixed(4),
    spanX: +((x1 - x0)).toFixed(4),
    spanY: +((y1 - y0)).toFixed(4),
    edge: +Math.max(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1)).toFixed(4),
    idleJ1: +(v.flowAction.idleJ1 * 180 / Math.PI).toFixed(4),
  };
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });

  const run = async (tag, w, h, hidePanels) => {
    const pg = await b.newPage();
    await pg.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
    await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await new Promise(r => setTimeout(r, 1200));
    if (hidePanels) {
      await pg.evaluate(() => {
        document.querySelectorAll('.panel--left,.panel--right').forEach(e => { e.style.display = 'none'; });
      });
      await new Promise(r => setTimeout(r, 600));   // 等 ResizeObserver 把新的 aspect 推给相机
    }
    const before = await pg.evaluate(MEASURE);
    await pg.evaluate(() => window.__twin.resetView());
    await new Promise(r => setTimeout(r, 500));
    const after = await pg.evaluate(MEASURE);
    await pg.screenshot({ path: path.join(OUT, `after_${tag}.png`) });
    await pg.close();
    return { tag, before, after };
  };

  const r1 = await run('narrow715', 715, 1024, true);
  const r2 = await run('wide1600', 1600, 900, false);
  console.log(JSON.stringify([r1, r2], null, 1));
  await b.close();
  srv.close();
})();
