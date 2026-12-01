// 夹爪几何的 x / z 分布直方图（第 102 轮，定挖除盒的紧边界）
// 只统计台板下方 y∈[1.70,2.074]、且离 (−0.19,0.96) 半径 0.10 内的三角面质心，
// 排除 FLOW_* 子树。输出 x 与 z 各 5 mm 一格的计数，夹爪本体是连续的一片，
// 台腿 / 铝型材是两端的孤立格。
// node tools/qa/_grip102_hist.js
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
  await new Promise(r => server.listen(9316, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9316/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const isFlow = (o) => { let p = o; while (p) { if (/^FLOW_/.test(p.name || '')) return true; p = p.parent; } return false; };
    const CX = -0.19, CZ = 0.96, R = 0.115, Y0 = 1.700, Y1 = 2.0745;
    const meshes = [];
    tw.scene.traverse(o => { if (o.isMesh && o.visible && o.geometry && !isFlow(o)) meshes.push(o); });
    const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
    const hx = new Map(), hz = new Map(), hy = new Map();
    const names = new Map();
    let n = 0;
    for (const m of meshes) {
      const g = m.geometry, pos = g.attributes.position, idx = g.index, mw = m.matrixWorld;
      const cnt = idx ? idx.count : pos.count;
      for (let i = 0; i < cnt; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3);
        if (ctr.y < Y0 || ctr.y > Y1) continue;
        if (Math.hypot(ctr.x - CX, ctr.z - CZ) > R) continue;
        n++;
        const kx = Math.floor(ctr.x / 0.005) * 0.005, kz = Math.floor(ctr.z / 0.005) * 0.005, ky = Math.floor(ctr.y / 0.005) * 0.005;
        hx.set(kx, (hx.get(kx) || 0) + 1);
        hz.set(kz, (hz.get(kz) || 0) + 1);
        hy.set(ky, (hy.get(ky) || 0) + 1);
        names.set(m.name, (names.get(m.name) || 0) + 1);
      }
    }
    const ser = (h) => [...h.entries()].sort((p, q) => p[0] - q[0]).map(([k, v]) => [+k.toFixed(3), v]);
    return { n, names: [...names.entries()], hx: ser(hx), hz: ser(hz), hy: ser(hy) };
  });
  const fmt = (arr) => arr.map(([k, v]) => k.toFixed(3).padStart(7) + ' ' + String(v).padStart(6) + ' ' + '#'.repeat(Math.min(60, Math.round(v / 40)))).join('\n');
  console.log('面数', out.n, ' 网格', JSON.stringify(out.names));
  console.log('\n--- x 分布 ---\n' + fmt(out.hx));
  console.log('\n--- z 分布 ---\n' + fmt(out.hz));
  console.log('\n--- y 分布 ---\n' + fmt(out.hy));
  if (errs.length) console.log(errs.join('\n'));
  await b.close(); server.close();
})();
