/**
 * 第 136 轮：量「搬运至固定台」末帧（盒子仍被夹持）与落位帧（写入 FIX_POS）的盒子位置差。
 * 若差值为 0，说明落地无跳变；若不为 0，就是用户看到的「没放准」。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9558;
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
  await pg.setViewport({ width: 1200, height: 800, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const snap = () => {
      const bb = new T.Box3().setFromObject(fa.box);
      return {
        seg: fa.seg, t: +fa.t.toFixed(3), held: fa.held,
        pos: [fa.box.position.x, fa.box.position.y, fa.box.position.z].map(n => +n.toFixed(4)),
        min: [bb.min.x, bb.min.y, bb.min.z].map(n => +n.toFixed(4)),
        max: [bb.max.x, bb.max.y, bb.max.z].map(n => +n.toFixed(4)),
        grip: (() => { const g = fa.gripPoint(); return [g.x, g.y, g.z].map(n => +n.toFixed(4)); })(),
      };
    };
    fa.trigger();
    let n = 0;
    const trail = [];
    let last13 = null, first14 = null, prevSeg = -1;
    while (n < 6000) {
      fa.update(1 / 60); n++;
      if (fa.seg === 13) last13 = snap();
      if (fa.seg === 14 && !first14) first14 = snap();
      if (fa.seg === 14) break;
    }
    return { frames: n, last13, first14 };
  });
  console.log(JSON.stringify(res, null, 1));
  if (res.last13 && res.first14) {
    const d = (a, b2) => [0, 1, 2].map(i => +(b2[i] - a[i]).toFixed(4));
    console.log('JUMP pos  =', d(res.last13.pos, res.first14.pos));
    console.log('JUMP min  =', d(res.last13.min, res.first14.min));
    console.log('JUMP max  =', d(res.last13.max, res.first14.max));
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
