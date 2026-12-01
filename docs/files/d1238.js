// 探针：量出现有「下料机械手」整组与各材质子网格的世界包围盒，用于 STL 原位对齐
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9341, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9341/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const out = await pg.evaluate(() => {
    const TH = window.__THREE || window.THREE;
    const v = window.__twin; v.scene.updateMatrixWorld(true);
    const f = n => +(n * 1000).toFixed(1);
    const G = v.unloadArm && v.unloadArm.group;
    if (!G) return { err: 'no unloadArm group' };
    const res = { pos: [f(G.position.x), f(G.position.y), f(G.position.z)],
                  scale: G.scale.x, rot: [G.rotation.x, G.rotation.y, G.rotation.z], children: [] };
    const all = new TH.Box3().setFromObject(G);
    res.total = { x: [f(all.min.x), f(all.max.x)], y: [f(all.min.y), f(all.max.y)], z: [f(all.min.z), f(all.max.z)] };
    res.totalSize = [f(all.max.x - all.min.x), f(all.max.y - all.min.y), f(all.max.z - all.min.z)];
    for (const m of G.children) {
      const bx = new TH.Box3().setFromObject(m);
      if (bx.isEmpty()) continue;
      res.children.push({
        n: m.name || m.material?.name || '?', type: m.type, tris: m.geometry?.index ? m.geometry.index.count / 3 : (m.geometry?.attributes?.position?.count || 0) / 3,
        x: [f(bx.min.x), f(bx.max.x)], y: [f(bx.min.y), f(bx.max.y)], z: [f(bx.min.z), f(bx.max.z)],
      });
    }
    res.meshKeys = Object.keys(v.unloadArm.meshes || {});
    return res;
  });
  fs.writeFileSync(path.join(ROOT, '_checks/unload_box.json'), JSON.stringify(out, null, 1));
  console.log('pos', out.pos, 'scale', out.scale, 'rot', out.rot);
  console.log('total', out.total, 'size', out.totalSize);
  for (const c of out.children.sort((a, b) => (b.y[1] - b.y[0]) - (a.y[1] - a.y[0])))
    console.log(c.n.padEnd(30), String(c.tris).padStart(7), 'x', c.x.join('~'), 'y', c.y.join('~'), 'z', c.z.join('~'));
  console.log('pageerror:', errs.length ? errs.join('\n') : '无');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
