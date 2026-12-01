// 台板腹下夹爪区：ASCII 占据图（第 102 轮）
// 逐 5 mm 高度层输出 x-z 占据（'#' = 有面），用来认「本体 / 爪指 / 吊架」的位置，
// 并单独标出 FLOW_TOOL 的三角面（'o'）以便区分程序化替身与模型自带几何。
// node tools/qa/_grip102_map.js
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
  await new Promise(r => server.listen(9314, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9314/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    const isFlow = (o) => { let p = o; while (p) { if (/^FLOW_/.test(p.name || '')) return true; p = p.parent; } return false; };
    const meshes = [];
    tw.scene.traverse(o => { if (o.isMesh && o.visible && o.geometry) meshes.push(o); });

    const X0 = -0.300, X1 = -0.060, Z0 = 0.860, Z1 = 1.080, C = 0.005;
    const Y0 = 1.760, Y1 = 2.080, DY = 0.010;
    const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
    const layers = [];
    for (let y = Y0; y < Y1; y += DY) layers.push({ y, m: new Map() });
    const other = new Map();   // 非 BATCH_新_深灰件 的网格名 → 该层三角数
    for (const m of meshes) {
      const g = m.geometry, pos = g.attributes.position, idx = g.index, mw = m.matrixWorld;
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3);
        if (ctr.x < X0 || ctr.x >= X1 || ctr.z < Z0 || ctr.z >= Z1 || ctr.y < Y0 || ctr.y >= Y1) continue;
        const li = Math.floor((ctr.y - Y0) / DY);
        const L = layers[li]; if (!L) continue;
        const k = Math.floor((ctr.x - X0) / C) + ',' + Math.floor((ctr.z - Z0) / C);
        const prev = L.m.get(k);
        const mark = isFlow(m) ? 'o' : '#';
        if (prev !== '#') L.m.set(k, mark);
        const nm = isFlow(m) ? 'FLOW_*' : (m.name || '(无名)');
        other.set(nm, (other.get(nm) || 0) + 1);
      }
    }
    const nx = Math.round((X1 - X0) / C), nz = Math.round((Z1 - Z0) / C);
    const header = '      x ' + X0.toFixed(3) + ' → ' + X1.toFixed(3) + '   (' + nx + ' 列, 每列 5 mm)';
    const out = { header, nx, nz, X0, Z0, C, other: [...other.entries()], rows: [] };
    // 顶部刻度（每 10 mm 一个 z 标注）
    for (let li = layers.length - 1; li >= 0; li--) {
      const L = layers[li];
      if (!L.m.size) continue;
      const rows = [];
      for (let j = 0; j < nz; j++) {
        let s = '';
        for (let i = 0; i < nx; i++) s += (L.m.get(i + ',' + j) || ' ');
        rows.push(s);
      }
      out.rows.push({ y: +L.y.toFixed(3), n: L.m.size, g: rows });
    }
    out.zAxis = Array.from({ length: nz }, (_, j) => +(Z0 + j * C).toFixed(3));
    out.xAxis = Array.from({ length: nx }, (_, i) => +(X0 + i * C).toFixed(3));
    return out;
  });
  console.log('网格统计:', JSON.stringify(out.other));
  console.log(out.header);
  console.log('z 轴（行）:', out.zAxis.filter((_, i) => i % 4 === 0).join(' '));
  console.log('x 轴（列）:', out.xAxis.filter((_, i) => i % 4 === 0).join(' '));
  for (const r of out.rows) {
    console.log('\ny=' + r.y.toFixed(3) + '  面格 ' + r.n);
    for (let j = 0; j < r.g.length; j++) console.log('  ' + r.g[j] + '  z=' + out.zAxis[j].toFixed(2));
  }
  if (errs.length) console.log(errs.join('\n'));
  await b.close(); server.close();
})();
