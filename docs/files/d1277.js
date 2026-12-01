/**
 * 第 136 轮：盘点场景树 —— 总共多少 mesh、多少可见、可见性由谁控制。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9545;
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
  await new Promise(r => setTimeout(r, 6000));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const out = {};
    out.twinKeys = Object.keys(v).slice(0, 60);
    out.sceneKids = (v.scene ? v.scene.children : []).map(c => ({
      name: c.name || '(unnamed)', type: c.type, visible: c.visible, kids: c.children.length,
    }));
    const stat = (root) => {
      let mesh = 0, vis = 0, hiddenTop = [];
      root.traverse(t => {
        if (!t.isMesh) return;
        mesh++;
        let p = t, ok = true;
        while (p) { if (!p.visible) { ok = false; if (p === t) hiddenTop.push((t.name || '?') + ' self'); break; } p = p.parent; }
        if (ok) vis++;
      });
      return { mesh, vis };
    };
    out.root = stat(v.root);
    out.scene = v.scene ? stat(v.scene) : null;
    // 谁把它藏了？逐级看 root 的父链
    const chain = [];
    let p = v.root;
    while (p) { chain.push({ name: p.name || '(unnamed)', type: p.type, visible: p.visible }); p = p.parent; }
    out.chain = chain;
    // 台面01 的包围盒（真实可见的板）
    const t1 = v.root.getObjectByName('工作台_台面01');
    if (t1) {
      const bb = new T.Box3().setFromObject(t1);
      out.tai01 = { min: [bb.min.x, bb.min.y, bb.min.z].map(n => +n.toFixed(4)), max: [bb.max.x, bb.max.y, bb.max.z].map(n => +n.toFixed(4)) };
    }
    out.hiddenSamples = [];
    v.root.traverse(t => {
      if (t.isMesh && !t.visible && out.hiddenSamples.length < 12) out.hiddenSamples.push(t.name || '(unnamed)');
    });
    return out;
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
