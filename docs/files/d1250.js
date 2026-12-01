// 点胶阀装配体检：包围盒 / 各件高度 / 与座孔的径向间隙 / 与工装06 的相交判断
// node probe_valve2.js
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
  await new Promise(r => server.listen(9282, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9282/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const res = await pg.evaluate(async () => {
    const THREE = await import('/lib/three.module.min.js');
    const v = window.__twin, g = v.dispenseValve.group;
    const SP = 0.00238555;                           // 场景单位 / 真实 mm（1 mm → 0.002386）
    const mm = s => +(s / SP).toFixed(2);
    const CX = g.position.x, CZ = g.position.z;

    const per = [];
    let maxRBelowRim = 0, minY = 1e9, maxY = -1e9;
    const rim = 2.199, boreR = 11.5 * SP;            // Φ23 通孔（半径 11.5 mm）
    g.updateMatrixWorld(true);
    const vv = new THREE.Vector3();
    for (const m of g.children) {
      const pos = m.geometry.attributes.position;
      const bb = new THREE.Box3();
      let mr = 0, yLo = 1e9, yHi = -1e9;
      for (let i = 0; i < pos.count; i++) {
        vv.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        bb.expandByPoint(vv);
        const r = Math.hypot(vv.x - CX, vv.z - CZ);
        if (vv.y < rim) { mr = Math.max(mr, r); yLo = Math.min(yLo, vv.y); }
        yHi = Math.max(yHi, vv.y);
      }
      per.push({ name: m.name, yLo: +yLo.toFixed(4), yHi: +yHi.toFixed(4), maxR: mm(mr) });
      if (yLo < 1e8) maxRBelowRim = Math.max(maxRBelowRim, mr);
      minY = Math.min(minY, bb.min.y); maxY = Math.max(maxY, bb.max.y);
    }

    // 与工装06 的三角面相交粗测：取阀在 rim 以下的顶点，判断是否落在座环实体里
    const solid = [];                                 // 座环：boreR ≤ r ≤ 24mm，rim−33mm ≤ y ≤ rim
    const rOut = 24 * SP, rimBot = 2.199 - 33 * SP;   // 座环实体：r 11.5~24 mm，高 33 mm
    for (const m of g.children) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        vv.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const r = Math.hypot(vv.x - CX, vv.z - CZ);
        if (vv.y > rimBot && vv.y < rim - 1e-5 && r > boreR - 1e-6 && r < rOut) {
          solid.push(+mm(r).toFixed(1));
        }
      }
    }
    // 座面 4 个 M4 的极角（45/135/225/315），阀上有没有低于座面的东西落在这些位置
    return {
      center: [+CX.toFixed(3), +CZ.toFixed(3)],
      bbox: [+minY.toFixed(4), +maxY.toFixed(4)],
      sizeMM: [mm(new THREE.Box3().setFromObject(g).max.x - new THREE.Box3().setFromObject(g).min.x),
               mm(maxY - minY)],
      rim, boreDiaMM: 23, maxRBelowRimMM: mm(maxRBelowRim), clearanceMM: +(11.5 - mm(maxRBelowRim)).toFixed(2),
      insideSolidSamples: solid.length,
      solidRadii: [...new Set(solid)].sort((a, b) => a - b).slice(0, 12),
      per: per.sort((a, b) => a.yLo - b.yLo),
    };
  });
  console.log(JSON.stringify(res, null, 1));
  await b.close(); server.close();
})();
