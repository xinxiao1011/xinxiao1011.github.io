/**
 * 第 132 轮（追加）：把「小臂 + 腕部」从竖直向上整体向下转 90° —— 扫 j3 找「与大臂严格 90°」的解，
 * 同时看 j5 保持 +5° 时法兰轴落在什么仰角（腕部是随小臂刚性转的，j5 不动）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round132');
const PORT = 9520;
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
  fs.mkdirSync(OUT, { recursive: true });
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
  await new Promise(r => setTimeout(r, 1800));

  const rows = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const W = o => o.getWorldPosition(new T.Vector3());
    const q = o => o.getWorldQuaternion(new T.Quaternion());
    const base = W(fa.rigs.J1);
    const camAz = Math.atan2(v.camera.position.z - base.z, v.camera.position.x - base.x);
    const deg = r => +(r * 180 / Math.PI).toFixed(2);
    const out = [];
    for (const j3d of [0, 2, 4, 5.38, 6, 8, 10, 12]) {
      const p = { j1: fa.idleJ1, j2: 0, j3: j3d * Math.PI / 180, j5: 5 * Math.PI / 180 };
      fa.setPose(p);
      const j2 = W(fa.rigs.J2), j3 = W(fa.rigs.J3), j4 = W(fa.rigs.J4), j6 = W(fa.rigs.J6);
      const upper = j3.clone().sub(j2).normalize();
      const fore = j4.clone().sub(j3).normalize();
      const tool = new T.Vector3(0, 0, 1).applyQuaternion(q(fa.rigs.J6)).normalize();
      out.push({
        j3: j3d,
        upperTilt: deg(Math.acos(upper.y)),          // 大臂偏离竖直
        elbowDeg: deg(Math.acos(Math.max(-1, Math.min(1, upper.dot(fore))))),  // 大臂与小臂夹角
        foreElev: deg(Math.asin(fore.y)),
        foreAz: deg(Math.atan2(fore.z, fore.x)),
        toolElev: deg(Math.asin(tool.y)),
        toolAz: deg(Math.atan2(tool.z, tool.x) - camAz),
        j6: j6.toArray().map(n => +n.toFixed(3)),
      });
    }
    fa.applyRest();
    return out;
  });
  console.log(JSON.stringify(rows, null, 1));

  // 出三张候选：j3 = 0 / 5.38 / 8，看谁「与大臂 90°」最像
  for (const j3d of [0, 5.38, 8]) {
    await pg.evaluate((d) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction;
      fa.setPose({ j1: fa.idleJ1, j2: 0, j3: d * Math.PI / 180, j5: 5 * Math.PI / 180 });
      v.resetView && v.resetView();
      v.toggleLabels(false);
    }, j3d);
    await new Promise(r => setTimeout(r, 800));
    await pg.screenshot({ path: path.join(OUT, `cand_j3_${String(j3d).replace('.', 'p')}.png`) });
  }
  await b.close(); srv.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
