/**
 * 第 136 轮：多重射线叠加 —— 在固定台几个关键点向上穿透，列出所有命中面（含隐藏件、合并批次件）。
 * 用来判断「用户截图里的那块灰板」到底是哪一个件/哪一层。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9546;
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
    const v = window.__twin, T = window.__THREE;
    const all = [];
    v.scene.traverse(t => { if (t.isMesh) all.push(t); });
    const rc = new T.Raycaster(); rc.far = 4;
    const down = new T.Vector3(0, -1, 0);
    const vis = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
    const at = (x, z) => {
      rc.set(new T.Vector3(x, 2.60, z), down);
      return rc.intersectObjects(all, false).map(h => ({
        y: +h.point.y.toFixed(4), n: h.object.name || '(unnamed)', v: vis(h.object),
      }));
    };
    const pts = [
      ['标称盒心', 0.4165, 0.1233],
      ['坑左', 0.30, 0.1233], ['坑右', 0.53, 0.1233],
      ['坑前', 0.4165, -0.08], ['坑后', 0.4165, 0.33],
      ['板心', 0.4159, 0.1220],
    ];
    const out = {};
    for (const [k, x, z] of pts) out[k] = at(x, z);
    // 也列出所有 y>1.9 的可见 mesh 名单
    const hi = [];
    for (const t of all) {
      if (!vis(t)) continue;
      const bb = new T.Box3().setFromObject(t);
      if (bb.max.y > 1.9 && bb.min.x < 0.75 && bb.max.x > 0.1 && bb.min.z < 0.6 && bb.max.z > -0.3) {
        hi.push({
          n: t.name || '(unnamed)',
          min: [bb.min.x, bb.min.y, bb.min.z].map(n2 => +n2.toFixed(3)),
          max: [bb.max.x, bb.max.y, bb.max.z].map(n2 => +n2.toFixed(3)),
        });
      }
    }
    out.hi = hi.slice(0, 30);
    out.allCount = all.length;
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
