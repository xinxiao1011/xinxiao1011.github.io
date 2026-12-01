/**
 * 第 136 轮：解剖「工作台_工装45」的实际对象结构（类型/材质/可见性/子件），
 * 并直接对自身做射线，判断它到底是不是可命中的实体。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9543;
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
  await new Promise(r => setTimeout(r, 1200));

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const o = v.root.getObjectByName('工作台_工装45');
    const info = {
      type: o.type, isMesh: !!o.isMesh, isGroup: !!o.isGroup,
      visible: o.visible, childCount: o.children.length,
      material: o.material ? (o.material.type + ' / ' + (o.material.name || '')) : null,
      layers: o.layers.mask,
    };
    const kids = [];
    o.traverse(t => {
      if (t === o) return;
      kids.push({
        name: t.name || '(unnamed)', type: t.type, visible: t.visible,
        hasGeo: !!t.geometry,
        verts: t.geometry && t.geometry.attributes && t.geometry.attributes.position
          ? t.geometry.attributes.position.count : 0,
        matName: t.material ? (t.material.name || '') : '',
      });
    });
    info.kids = kids.slice(0, 40);
    info.kidCount = kids.length;

    // 直接对本件射线（递归），从上方打一发
    const rc = new T.Raycaster();
    const down = new T.Vector3(0, -1, 0);
    rc.far = 2;
    const probe = (x, z, targets, rec) => {
      rc.set(new T.Vector3(x, 2.30, z), down);
      const hs = rc.intersectObjects(targets, rec);
      return hs.slice(0, 3).map(h => ({ y: +h.point.y.toFixed(4), n: h.object.name || '(unnamed)' }));
    };
    info.raySelf = probe(0.4165, 0.1233, [o], true);
    info.rayRoot = probe(0.4165, 0.1233, [v.root], true).slice(0, 5);

    // 世界矩阵 / 缩放
    const wp = o.getWorldPosition(new T.Vector3());
    const ws = o.getWorldScale(new T.Vector3());
    info.worldPos = [wp.x, wp.y, wp.z].map(n => +n.toFixed(4));
    info.worldScale = [ws.x, ws.y, ws.z].map(n => +n.toFixed(4));
    return info;
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
