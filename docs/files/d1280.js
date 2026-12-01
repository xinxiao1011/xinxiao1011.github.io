/**
 * 第 136 轮：跑流程一到「放入固定台」（i=14），量盒子落位后的真实包围盒 / 朝向 / 与板、孔的关系。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9550;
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
  await pg.setViewport({ width: 1400, height: 900, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    // 确定性推进到第 14 段结束（盒子已落位）
    fa.trigger();
    let frames = 0;
    while (frames < 6000 && !(fa.stage === 0 && fa.seg >= 14)) { fa.update(1 / 60); frames++; }
    const D = r => +(r * 180 / Math.PI).toFixed(3);
    const bb = new T.Box3().setFromObject(fa.box);
    const s = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3());
    const q = fa.box.getWorldQuaternion(new T.Quaternion());
    const e = new T.Euler().setFromQuaternion(q, 'YXZ');
    // 盒底四角
    const corners = [];
    for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      corners.push([+(c.x + dx * s.x / 2).toFixed(4), +(c.z + dz * s.z / 2).toFixed(4)]);
    }
    return {
      frames, seg: fa.seg, stage: fa.stage, held: fa.held,
      box: {
        size: [s.x, s.y, s.z].map(n => +n.toFixed(4)),
        min: [bb.min.x, bb.min.y, bb.min.z].map(n => +n.toFixed(4)),
        max: [bb.max.x, bb.max.y, bb.max.z].map(n => +n.toFixed(4)),
        center: [c.x, c.y, c.z].map(n => +n.toFixed(4)),
        pos: [fa.box.position.x, fa.box.position.y, fa.box.position.z].map(n => +n.toFixed(4)),
        yawDeg: D(e.y * 0), worldYaw: D(2 * Math.atan2(q.y, q.w)),
        cornersXZ: corners,
      },
      plate: { x: [0.2344, 0.5974], z: [-0.2263, 0.4704], top: 2.0100 },
      hole: { x: [0.364, 0.454], z: [0.210, 0.276] },
    };
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
