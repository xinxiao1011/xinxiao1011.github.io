/**
 * 第 136 轮：找出固定台板面上的「两个白色定位销」——按小尺寸 + 非深灰材质筛，
 * 给出世界坐标、直径、轴向。盒子应当以这对销定位。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9553;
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
  await pg.setViewport({ width: 1400, height: 1100, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3000));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const vis = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
    // 板面区域内的所有可见 mesh（含隐藏件名，方便认件），只要 bbox 与区域相交
    const X0 = 0.30, X1 = 0.56, Z0 = -0.05, Z1 = 0.30;
    const list = [];
    v.scene.traverse(t => {
      if (!t.isMesh) return;
      const bb = new T.Box3().setFromObject(t);
      if (bb.max.x < X0 || bb.min.x > X1 || bb.max.z < Z0 || bb.min.z > Z1) return;
      if (bb.max.y < 2.005 || bb.min.y > 2.20) return;
      const s = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3());
      list.push({
        n: t.name || '(unnamed)', vis: vis(t),
        mat: t.material ? (t.material.name || t.material.type) : '',
        col: t.material && t.material.color ? '#' + t.material.color.getHexString() : '',
        size: [s.x, s.y, s.z].map(q => +(q * 1000).toFixed(1)),
        c: [c.x, c.y, c.z].map(q => +q.toFixed(4)),
        bmin: [bb.min.x, bb.min.y, bb.min.z].map(q => +q.toFixed(4)),
        bmax: [bb.max.x, bb.max.y, bb.max.z].map(q => +q.toFixed(4)),
      });
    });
    list.sort((a, b2) => (a.size[0] * a.size[2]) - (b2.size[0] * b2.size[2]));
    return { n: list.length, list: list.slice(0, 40) };
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
