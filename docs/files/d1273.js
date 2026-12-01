/**
 * 第 136 轮：量「固定台」这块板上到底有什么 —— 找出盒子该落的那个凹位/平板。
 * 输出：工装45 自身包围盒、子件清单、各子件包围盒；以及盒台源盒子的尺寸。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9541;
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
  await new Promise(r => setTimeout(r, 1500));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const r3 = n => +n.toFixed(4);
    const box = o => {
      const bb = new T.Box3().setFromObject(o);
      const s = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3());
      return {
        min: [bb.min.x, bb.min.y, bb.min.z].map(r3),
        max: [bb.max.x, bb.max.y, bb.max.z].map(r3),
        size: [s.x, s.y, s.z].map(r3),
        center: [c.x, c.y, c.z].map(r3),
      };
    };
    const out = {};
    const o45 = v.root.getObjectByName('工作台_工装45');
    out.has45 = !!o45;
    if (o45) {
      out.b45 = box(o45);
      out.children = [];
      o45.traverse(t => {
        if (t === o45 || !t.name) return;
        if (!t.isMesh) return;
        out.children.push({ name: t.name, b: box(t), visible: t.visible });
      });
    }
    // 找所有名字里带「固定」/「45」/「盒」的件
    out.named = [];
    v.root.traverse(t => {
      if (!t.name) return;
      if (/固定|盒|工装45|149|140/.test(t.name) && t.isMesh) {
        out.named.push({ name: t.name, b: box(t) });
      }
    });
    // 盒子源（盒台上的静止盒）
    const src = v.root.getObjectByName('工作台_工装149');
    out.src149 = src ? box(src) : 'MISSING';
    // 已克隆的盒子 group（flowAction 里）
    const fa = v.flowAction;
    out.flowKeys = Object.keys(fa).filter(k => /box|lid|grip|pos/i.test(k)).slice(0, 40);
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
