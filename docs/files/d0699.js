// 量「末端放置台腹下那具夹爪」在合批网格里的真实几何（第 102 轮）
// 只统计场景里除 FLOW_TOOL / FLOW_VAC / 机器人 / HMI 之外的网格，
// 在台板下方取一个盒子 → 三角面质心 → 4 mm 体素 → 6 邻接连通聚类 → 各块包围盒 + 轴向统计。
// node tools/qa/_grip102_baked.js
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
  await new Promise(r => server.listen(9313, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 800 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9313/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    // 台板腹下、夹爪所在的那一块（比夹爪本身宽一圈，留余量）
    const box = new THREE.Box3(new THREE.Vector3(-0.360, 1.700, 0.850), new THREE.Vector3(-0.020, 2.0790, 1.070));
    const meshes = [];
    tw.scene.traverse(o => { if (o.isMesh && o.visible && o.geometry) meshes.push(o); });
    const skip = (o) => /^FLOW_/.test(o.name) || /^VAC_/.test(o.name) || o.name === 'VACUUM_CUP' ||
      o.userData.irbPart || o.userData.hmiPart;

    const V = 0.004, key = (i, j, k) => i + ',' + j + ',' + k;
    const vox = new Map();
    const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), ctr = new THREE.Vector3();
    const perMesh = new Map();
    let tot = 0;
    for (const m of meshes) {
      if (skip(m)) continue;
      const g = m.geometry, pos = g.attributes.position, idx = g.index;
      const mw = m.matrixWorld;
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        b2.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
        ctr.copy(a).add(b2).add(c).multiplyScalar(1 / 3);
        if (!box.containsPoint(ctr)) continue;
        tot++;
        perMesh.set(m.name, (perMesh.get(m.name) || 0) + 1);
        const k = key(Math.floor(ctr.x / V), Math.floor(ctr.y / V), Math.floor(ctr.z / V));
        let v = vox.get(k); if (!v) { v = { n: 0, meshes: new Set() }; vox.set(k, v); }
        v.n++; v.meshes.add(m.name);
      }
    }
    const keys = [...vox.keys()];
    const par = new Map(keys.map(k => [k, k]));
    const find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
    const uni = (x, y) => { x = find(x); y = find(y); if (x !== y) par.set(x, y); };
    for (const k of keys) {
      const [i, j, l] = k.split(',').map(Number);
      for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
        const k2 = key(i + d[0], j + d[1], l + d[2]);
        if (par.has(k2)) uni(k, k2);
      }
    }
    const groups = new Map();
    for (const k of keys) {
      const r = find(k);
      let g = groups.get(r);
      if (!g) { g = { n: 0, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], meshes: new Set(), vox: 0 }; groups.set(r, g); }
      const v = vox.get(k); g.n += v.n; g.vox++;
      for (const nm of v.meshes) g.meshes.add(nm);
      const [i, j, l] = k.split(',').map(Number);
      const p = [i * V, j * V, l * V];
      for (let q = 0; q < 3; q++) { g.min[q] = Math.min(g.min[q], p[q]); g.max[q] = Math.max(g.max[q], p[q] + V); }
    }
    const cl = [...groups.values()].sort((x, y) => y.vox - x.vox).map(g => ({
      tris: g.n, vox: g.vox,
      min: g.min.map(v => +v.toFixed(4)), max: g.max.map(v => +v.toFixed(4)),
      size: g.max.map((v, q) => +((v - g.min[q]) * 1000).toFixed(1)),
      meshes: [...g.meshes].slice(0, 6)
    }));

    // 整个盒子内所有三角面的总包围盒 + 沿三轴的占据直方图（判断爪指分开的方向）
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (const k of keys) {
      const [i, j, l] = k.split(',').map(Number);
      mn[0] = Math.min(mn[0], i * V); mn[1] = Math.min(mn[1], j * V); mn[2] = Math.min(mn[2], l * V);
      mx[0] = Math.max(mx[0], i * V + V); mx[1] = Math.max(mx[1], j * V + V); mx[2] = Math.max(mx[2], l * V + V);
    }
    const hist = (axis, lo, hi, step, yLo, yHi) => {
      const out = [];
      for (let t = lo; t < hi; t += step) {
        let n = 0;
        for (const [k, v] of vox) {
          const p = k.split(',').map(Number);
          const c = [p[0] * V, p[1] * V, p[2] * V];
          if (c[axis] >= t && c[axis] < t + step && c[1] >= yLo && c[1] <= yHi) n += v.n;
        }
        out.push([+t.toFixed(3), n]);
      }
      return out;
    };
    return {
      box: [box.min.toArray(), box.max.toArray()], tot,
      perMesh: [...perMesh.entries()].map(([n, c]) => ({ n, c })),
      bbox: { min: mn.map(v => +v.toFixed(4)), max: mx.map(v => +v.toFixed(4)) },
      clusters: cl,
      hx: hist(0, mn[0], mx[0], 0.005, 1.70, 2.079),
      hz: hist(2, mn[2], mx[2], 0.005, 1.70, 2.079),
      hy: hist(1, mn[1], mx[1], 0.005, 1.70, 2.079),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  if (errs.length) console.log(errs.join('\n'));
  await b.close(); server.close();
})();
