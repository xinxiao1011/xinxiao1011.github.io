/**
 * 第 133c 轮：把「滑桥1/2」这两个标签的锚点在当前标准机位下投影出来，
 * 再顺带把该处的实际着色件名字（hoverTip 同源）读出来，确认用户在截图里指的是哪两块板。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9539;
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
  await new Promise(r => setTimeout(r, 2000));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const D = r => +(r * 180 / Math.PI).toFixed(2);
    const out = { labels: [], hover: [] };

    // 标签锚点：在 DOM 里找 data-* 或文本，直接读 three 里的标注数组
    const cand = ['工作台_工装53', '工作台_工装54', '工作台_工装37', '工作台_工装55', '工作台_工装56'];
    for (const nm of cand) {
      const o = v.root.getObjectByName(nm);
      if (!o) { out.labels.push({ nm, missing: true }); continue; }
      const bb = new T.Box3().setFromObject(o);
      const c = bb.getCenter(new T.Vector3());
      const s = bb.getSize(new T.Vector3());
      const p = c.clone().project(v.camera);
      out.labels.push({
        nm,
        px: [+((p.x + 1) / 2 * innerWidth).toFixed(0), +((1 - p.y) / 2 * innerHeight).toFixed(0)],
        size: [s.x, s.y, s.z].map(n => +n.toFixed(3)),
        center: [c.x, c.y, c.z].map(n => +n.toFixed(3)),
      });
    }

    // 机械臂底座与「滑桥1」包围盒的相对关系（方位）
    const base = fa.rigs.J1.getWorldPosition(new T.Vector3());
    const o53 = v.root.getObjectByName('工作台_工装53');
    if (o53) {
      const bb = new T.Box3().setFromObject(o53);
      const c = bb.getCenter(new T.Vector3());
      out.rel = {
        dx: +(c.x - base.x).toFixed(3), dz: +(c.z - base.z).toFixed(3),
        az: D(Math.atan2(c.z - base.z, c.x - base.x)), dist: +Math.hypot(c.x - base.x, c.z - base.z).toFixed(3),
      };
    }
    out.idle = { j1: D(fa.idleJ1), foreAz: D(Math.atan2(
      fa.rigs.J4.getWorldPosition(new T.Vector3()).z - fa.rigs.J3.getWorldPosition(new T.Vector3()).z,
      fa.rigs.J4.getWorldPosition(new T.Vector3()).x - fa.rigs.J3.getWorldPosition(new T.Vector3()).x)) };
    return out;
  });
  console.log(JSON.stringify(res, null, 1));

  // 悬停在若干候选像素上，读 hoverTip 文本，确认那些大板到底是什么件
  const probes = [[1010, 560], [1060, 600], [1100, 640], [980, 520], [900, 560]];
  for (const [x, y] of probes) {
    await pg.mouse.move(x, y);
    await new Promise(r => setTimeout(r, 260));
    const t = await pg.evaluate(() => {
      const el = document.querySelector('#hoverTip, .hover-tip, #tip');
      return el ? el.textContent.trim() : '(no tip)';
    });
    console.log(x, y, '→', t);
    if (t && t !== '(no tip)') res.hover.push([x, y, t]);
  }
  await pg.screenshot({ path: path.join(__dirname, '_scratch', 'round133b', 'probe_std.png') });
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
