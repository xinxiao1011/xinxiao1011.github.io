/* 第 142 轮 · 探针 A：摸清「腕部 ↔ 摄像头1」这一块的部件构成
 * 目的：
 *   1) 摄像头1（工作台_工装67）到底由哪些 mesh 组成、世界包围盒多大；
 *   2) 这些 mesh 的父链（是不是挂在某个支架上）；
 *   3) 六轴臂腕部（IRB_J4_WRIST / IRB_J6_FLANGE）由哪些 mesh 组成、包围盒多大。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9710;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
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
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2200));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE;
    const roots = [];
    for (const nm of ['工作台_工装67', '工作台_工装41']) {
      const o = v.root.getObjectByName(nm) || v.scene.getObjectByName(nm);
      roots.push({ nm, found: !!o });
    }

    const chain = (o) => { const a = []; let p = o; while (p && a.length < 8) { a.push(p.name || '(' + p.type + ')'); p = p.parent; } return a; };

    const bb = (o) => {
      const b = new T.Box3().setFromObject(o);
      return [b.min.toArray().map(n => +n.toFixed(4)), b.max.toArray().map(n => +n.toFixed(4))];
    };

    const info = (nm) => {
      const o = v.root.getObjectByName(nm) || v.scene.getObjectByName(nm);
      if (!o) return null;
      const subs = [];
      o.traverse(m => {
        if (!m.isMesh) return;
        const mb = new T.Box3().setFromObject(m);
        subs.push({
          name: m.name, cn: m.userData.cn || null,
          bb: [mb.min.toArray().map(n => +n.toFixed(4)), mb.max.toArray().map(n => +n.toFixed(4))],
          tris: m.geometry ? (m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3) : 0,
          parent: m.parent && m.parent.name,
        });
      });
      return { chain: chain(o), bb: bb(o), subs };
    };

    /* 摄像头附近的所有 mesh：以工装67 的包围盒外扩 0.35 m 为窗口 */
    const cam = info('工作台_工装67');

    /* 六轴臂：把所有 IRB_ 开头 + 挂在 RIG_J4/J6 下的件列出来 */
    const wrist = [];
    v.root.traverse(o => {
      if (!o.isMesh) return;
      let p = o, hit = null;
      while (p) { if (p.name === 'IRB_J4_WRIST' || p.name === 'IRB_J6_FLANGE' || p.name === 'RIG_J4' || p.name === 'RIG_J6') { hit = p.name; break; } p = p.parent; }
      if (!hit) return;
      const mb = new T.Box3().setFromObject(o);
      wrist.push({ name: o.name, cn: o.userData.cn || null, hit, bb: [mb.min.toArray().map(n => +n.toFixed(4)), mb.max.toArray().map(n => +n.toFixed(4))] });
    });

    return { roots, cam, wrist, armParts: v.armParts, armHidden: v.armHidden };
  });

  console.log(JSON.stringify(out.roots));
  console.log('--- CAM67 chain:', JSON.stringify(out.cam && out.cam.chain), 'bb', JSON.stringify(out.cam && out.cam.bb));
  if (out.cam) out.cam.subs.forEach(s => console.log('  CAM67 sub', s.name, '|', s.cn, '|', s.parent, '|', JSON.stringify(s.bb), s.tris));
  console.log('--- wrist parts:');
  out.wrist.forEach(w => console.log('  ', w.hit, w.name, '|', w.cn, '|', JSON.stringify(w.bb)));
  console.log('--- armParts', JSON.stringify(out.armParts));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
