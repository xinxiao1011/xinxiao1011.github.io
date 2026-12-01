// 第 108 轮探针：找出「夹爪位圆法兰」与「台板腹下垂件」分别属于哪个网格
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9382, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9382/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(500);

  const res = await pg.evaluate(() => {
    const v = window.__twin, TH = window.__THREE;
    v.scene.updateMatrixWorld(true);
    const REG = { x0: -0.36, x1: 0.00, y0: 1.20, y1: 1.70, z0: 0.75, z1: 1.12 };   // 台板下方
    const out = [];
    const all = [];
    v.scene.traverse(o => { if (o.isMesh) all.push(o); });
    const a = new TH.Vector3(), b2 = new TH.Vector3(), c = new TH.Vector3(), ctr = new TH.Vector3();
    for (const o of all) {
      const g = o.geometry; if (!g || !g.attributes.position) continue;
      const bb = new TH.Box3().setFromObject(o);
      const hitBox = !(bb.max.x < REG.x0 || bb.min.x > REG.x1 || bb.max.y < REG.y0 || bb.min.y > REG.y1 || bb.max.z < REG.z0 || bb.min.z > REG.z1);
      if (!hitBox) continue;
      const pos = g.attributes.position, idx = g.index, m = o.matrixWorld;
      const tris = idx ? idx.count / 3 : pos.count / 3;
      let n = 0; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      // 只对大网格做逐面统计；小网格直接用包围盒
      const scan = tris > 2000;
      if (scan) {
        for (let i = 0; i < (idx ? idx.count : pos.count); i += 3) {
          const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
          a.fromBufferAttribute(pos, i0).applyMatrix4(m); b2.fromBufferAttribute(pos, i1).applyMatrix4(m); c.fromBufferAttribute(pos, i2).applyMatrix4(m);
          ctr.set((a.x + b2.x + c.x) / 3, (a.y + b2.y + c.y) / 3, (a.z + b2.z + c.z) / 3);
          if (ctr.x > REG.x0 && ctr.x < REG.x1 && ctr.y > REG.y0 && ctr.y < REG.y1 && ctr.z > REG.z0 && ctr.z < REG.z1) {
            n++;
            for (const p of [a, b2, c]) {
              mn[0] = Math.min(mn[0], p.x); mn[1] = Math.min(mn[1], p.y); mn[2] = Math.min(mn[2], p.z);
              mx[0] = Math.max(mx[0], p.x); mx[1] = Math.max(mx[1], p.y); mx[2] = Math.max(mx[2], p.z);
            }
          }
        }
      }
      out.push({ name: o.name, cn: o.userData.cn || '', mat: (o.material && o.material.name) || '', tris, vis: o.visible,
        scanOK: scan, inRegion: n,
        bb: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(x => +x.toFixed(4)),
        hit: scan ? [mn[0], mn[1], mn[2], mx[0], mx[1], mx[2]].map(x => +x.toFixed(4)) : null });
    }
    out.sort((p, q) => q.inRegion - p.inRegion || q.tris - p.tris);
    return { out, total: all.length };
  });
  console.log('scene meshes', res.total);
  for (const r of res.out) console.log(JSON.stringify(r));
  console.log('errs', errs);
  await b.close(); server.close();
})();
