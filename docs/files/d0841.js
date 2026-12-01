// 第 103 轮：三色灯增高前体检 —— 各件世界包围盒 / 立柱压缩量 / 机械臂可达包络
// node tools/qa/_lamp103_probe.js
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9321, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  pg.on('console', m => { const t = m.text(); if (/三色灯/.test(t)) errs.push('[log] ' + t); });
  await pg.goto('http://127.0.0.1:9321/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const root = tw.root;
    root.updateMatrixWorld(true);
    const names = ['补_三色灯_法兰', '补_三色灯_底座', '补_三色灯_立柱', '补_三色灯_绿', '补_三色灯_黄', '补_三色灯_红', '补_三色灯_顶盖', '补_三色灯_电缆'];
    const r4 = n => +n.toFixed(4);
    const parts = {};
    for (const n of names) {
      // 合批后原始 mesh 被 visible=false，但 matrixWorld 仍在，包围盒照常可取
      const o = root.getObjectByName(n);
      if (!o) { parts[n] = 'MISSING'; continue; }
      const bb = new THREE.Box3().setFromObject(o);
      parts[n] = {
        cx: r4((bb.min.x + bb.max.x) / 2), cz: r4((bb.min.z + bb.max.z) / 2),
        x: [r4(bb.min.x), r4(bb.max.x)], y: [r4(bb.min.y), r4(bb.max.y)], z: [r4(bb.min.z), r4(bb.max.z)],
        h: r4(bb.max.y - bb.min.y),
        sc: o.scale.toArray().map(v => +v.toFixed(5)),
        pos: o.position.toArray().map(v => +v.toFixed(4)),
        vis: o.visible,
      };
    }
    // 每件对应的合批网格名（看它被烘进哪个 BATCH_）
    // 灯整体
    const all = new THREE.Box3();
    for (const n of names) { const o = root.getObjectByName(n); if (o && n !== '补_三色灯_电缆') all.union(new THREE.Box3().setFromObject(o)); }
    const lampAll = { x: [r4(all.min.x), r4(all.max.x)], y: [r4(all.min.y), r4(all.max.y)], z: [r4(all.min.z), r4(all.max.z)] };
    return {
      scale: +tw.normalizeScale.toFixed(6),
      mm: +0.00238555,
      lampDrop: tw.lampDrop || null,
      parts, lampAll,
      batchNames: (() => { const s = []; tw.scene.traverse(o => { if (o.isMesh && /^BATCH_/.test(o.name)) s.push(o.name); }); return s; })(),
      objs: (() => { const s = []; root.traverse(o => { if (o.name && /灯/.test(o.name)) s.push(o.name + '|' + o.type); }); return s; })(),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  if (errs.length) console.log('--- logs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
