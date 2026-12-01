// 点胶阀装配核验：法兰是否压在座面、针尖是否在孔内、与外件是否穿插
// node verify_valve.js
const puppeteer = require('puppeteer-core'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9255, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto('http://127.0.0.1:9255/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const s = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, dv = v.dispenseValve;
    const bb = o => { const b = new THREE.Box3().setFromObject(o); return [b.min.toArray().map(x => +x.toFixed(4)), b.max.toArray().map(x => +x.toFixed(4))]; };
    const g = bb(dv.group);
    const fl = bb(dv.meshes.pomB);
    const st = bb(dv.meshes.steel);
    // 针尖：steel 里最低点就是针尖
    // 与座（工装01/06）的穿插：用 valve 的 12 个 mesh 逐一对 plate 做三角相交检测太重，
    // 改为采样：取 valve 每个 mesh 的顶点（世界）判断是否落在 plate bbox 内且 y 低于座面
    const plate = ['工作台_工装01', '工作台_工装06'];
    const plateMeshes = v.meshes.filter(m => plate.includes(m.name));
    const plateBB = plateMeshes.map(m => new THREE.Box3().setFromObject(m));
    let below = 0, deepest = 2.2, insideN = 0;
    const tmp = new THREE.Vector3();
    dv.group.traverse(o => {
      if (!o.isMesh) return;
      const pa = o.geometry.attributes.position;
      for (let i = 0; i < pa.count; i += 7) {
        tmp.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld);
        if (tmp.y < 2.19) {
          let hit = false;
          plateBB.forEach(pb => { if (pb.containsPoint(tmp)) hit = true; });
          if (hit) { insideN++; deepest = Math.min(deepest, tmp.y); }
        }
      }
    });
    let tri = 0;
    dv.group.traverse(o => { if (o.isMesh) tri += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; });
    return {
      group: g, flange: fl, steel: st,
      flangeMinY: fl[0][1], seatRim: 2.199,
      needleTipY: st[0][1], cupFloor: 2.120,
      meshes: dv.group.children.length, tri: Math.round(tri),
      valvesInsidePlate: insideN, deepestY: +deepest.toFixed(4),
      realMM: [0, 1, 2].map(i => Math.round((g[1][i] - g[0][i]) / v.normalizeScale * 1000)),
      labels: v.labels.length,
      valveLabel: (v.labels.find(l => l.spec.tag === 'VALVE') || {}).spec?.text,
    };
  });
  console.log(JSON.stringify(s, null, 1));
  console.log('ERR', JSON.stringify(errs));
  await b.close(); server.close();
})();
