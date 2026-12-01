// 第 104 轮：吸盘固定盘体检 —— 旧固定盘残留在哪 / 新吸盘各件世界包围盒 / 当前姿态
// node tools/qa/_cup104_probe.js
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
  await new Promise(r => server.listen(9331, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  pg.on('console', m => { const t = m.text(); if (/吸盘|挖除/.test(t)) errs.push('[log] ' + t); });
  await pg.goto('http://127.0.0.1:9331/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin;
    tw.root.updateMatrixWorld(true);
    const r4 = n => +n.toFixed(4);
    const AX = -0.4425, AZ = 0.871;

    // —— ① BATCH 三角面：吸盘轴 80 mm 半径内，按 5 mm 高度分层
    const V = new THREE.Vector3(), A = new THREE.Vector3(), Bv = new THREE.Vector3(), C = new THREE.Vector3();
    const layers = new Map();          // y 层 -> {n, rmax, xmin,xmax,zmin,zmax, byMesh:{}, theta:[] }
    const meshTot = {};
    tw.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const m = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        Bv.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        V.set((A.x + Bv.x + C.x) / 3, (A.y + Bv.y + C.y) / 3, (A.z + Bv.z + C.z) / 3);
        const r = Math.hypot(V.x - AX, V.z - AZ);
        if (r > 0.080) continue;
        if (V.y < 1.70 || V.y > 2.10) continue;
        const key = (Math.floor(V.y / 0.005) * 0.005).toFixed(3);
        let L = layers.get(key);
        if (!L) { L = { y: +key, n: 0, rmax: 0, xmin: 9, xmax: -9, zmin: 9, zmax: -9, byMesh: {}, th: [] }; layers.set(key, L); }
        L.n++; L.rmax = Math.max(L.rmax, r);
        L.xmin = Math.min(L.xmin, V.x); L.xmax = Math.max(L.xmax, V.x);
        L.zmin = Math.min(L.zmin, V.z); L.zmax = Math.max(L.zmax, V.z);
        L.byMesh[o.name] = (L.byMesh[o.name] || 0) + 1;
        meshTot[o.name] = (meshTot[o.name] || 0) + 1;
        L.th.push(Math.round(Math.atan2(V.z - AZ, V.x - AX) * 180 / Math.PI));
      }
    });
    const layerArr = [...layers.values()].sort((a, b2) => a.y - b2.y).map(L => {
      const th = L.th.slice().sort((a, b2) => a - b2);
      return {
        y: L.y, n: L.n, rmax: r4(L.rmax),
        x: [r4(L.xmin), r4(L.xmax)], z: [r4(L.zmin), r4(L.zmax)],
        th: [th[0], th[th.length - 1]], mesh: L.byMesh,
      };
    });

    // —— ② 旧固定盘：y 1.98~2.09 内所有三角面（不限半径）看它的横向轮廓
    const disc = new Map();            // 2 mm 格
    const dStat = { n: 0, x: [9, -9], y: [9, -9], z: [9, -9], rmax: 0 };
    tw.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      if (!idx) return;
      const m = o.matrixWorld;
      for (let i = 0; i < idx.count; i += 3) {
        A.fromBufferAttribute(pos, idx.getX(i)).applyMatrix4(m);
        Bv.fromBufferAttribute(pos, idx.getX(i + 1)).applyMatrix4(m);
        C.fromBufferAttribute(pos, idx.getX(i + 2)).applyMatrix4(m);
        V.set((A.x + Bv.x + C.x) / 3, (A.y + Bv.y + C.y) / 3, (A.z + Bv.z + C.z) / 3);
        if (V.y < 2.005 || V.y > 2.085) continue;
        const r = Math.hypot(V.x - AX, V.z - AZ);
        if (r > 0.16) continue;        // 只关心吸盘座这一圈
        dStat.n++;
        dStat.x = [Math.min(dStat.x[0], V.x), Math.max(dStat.x[1], V.x)];
        dStat.y = [Math.min(dStat.y[0], V.y), Math.max(dStat.y[1], V.y)];
        dStat.z = [Math.min(dStat.z[0], V.z), Math.max(dStat.z[1], V.z)];
        dStat.rmax = Math.max(dStat.rmax, r);
        const k = Math.round(V.x / 0.004) + ',' + Math.round(V.z / 0.004);
        disc.set(k, (disc.get(k) || 0) + 1);
      }
    });
    // 该层的俯视占据图（4 mm 格，x 向 40 格 / z 向 40 格，以轴心为中心）
    const N = 40, g0 = {};
    for (const [k, v] of disc) {
      const [ix, iz] = k.split(',').map(Number);
      const u = ix - Math.round(AX / 0.004), w = iz - Math.round(AZ / 0.004);
      if (Math.abs(u) < N / 2 && Math.abs(w) < N / 2) g0[(u + N / 2) * N + (w + N / 2)] = v;
    }
    const rows = [];
    for (let w = 0; w < N; w++) {
      let s = '';
      for (let u = 0; u < N; u++) {
        const v = g0[u * N + w] || 0;
        s += v === 0 ? '.' : v < 2 ? '-' : v < 6 ? '+' : v < 20 ? 'O' : '#';
      }
      rows.push(s);
    }

    // —— ③ 新吸盘 FLOW_VAC 各网格世界包围盒
    const vac = tw.flowAction && tw.flowAction.vac;
    const cup = {};
    if (vac) {
      cup.pos = vac.position.toArray().map(r4);
      cup.rot = [r4(vac.rotation.x), r4(vac.rotation.y), r4(vac.rotation.z)];
      cup.scale = vac.scale.toArray().map(r4);
      cup.bbAll = (() => { const bb = new THREE.Box3().setFromObject(vac); return { x: [r4(bb.min.x), r4(bb.max.x)], y: [r4(bb.min.y), r4(bb.max.y)], z: [r4(bb.min.z), r4(bb.max.z)] }; })();
      cup.meshes = [];
      vac.traverse(o => {
        if (!o.isMesh) return;
        const bb = new THREE.Box3().setFromObject(o);
        cup.meshes.push({
          n: o.name, cn: o.userData.cn || '',
          x: [r4(bb.min.x), r4(bb.max.x)], y: [r4(bb.min.y), r4(bb.max.y)], z: [r4(bb.min.z), r4(bb.max.z)],
          verts: o.geometry.attributes.position.count,
          wpos: o.getWorldPosition(new THREE.Vector3()).toArray().map(r4),
          // 该件自身坐标系下的包围盒（含纵向偏置）
          lbb: (() => { const g = o.geometry; g.computeBoundingBox(); const q = g.boundingBox; return { y: [r4(q.min.y), r4(q.max.y)], x: [r4(q.min.x), r4(q.max.x)], z: [r4(q.min.z), r4(q.max.z)] }; })(),
          roty: r4(o.rotation.y),
        });
      });
    }

    // —— ④ 吸盘轴附近是否有别的独立件（非 BATCH，例如台子的分件）
    const near = [];
    tw.root.traverse(o => {
      if (!o.isMesh) return;
      if (/^BATCH_/.test(o.name)) return;
      if (o.userData && o.userData.noBatch) return;
      const bb = new THREE.Box3().setFromObject(o);
      const d = Math.hypot((bb.min.x + bb.max.x) / 2 - AX, (bb.min.z + bb.max.z) / 2 - AZ);
      if (d < 0.20 && bb.max.y > 1.9 && bb.min.y < 2.1) near.push({ n: o.name, d: r4(d), y: [r4(bb.min.y), r4(bb.max.y)] });
    });

    return {
      layers: layerArr,
      disc: { n: dStat.n, x: dStat.x.map(r4), y: dStat.y.map(r4), z: dStat.z.map(r4), rmax: r4(dStat.rmax) },
      rows,
      meshTot,
      vac: cup,
      near,
    };
  });
  console.log(JSON.stringify(out));
  if (errs.length) console.log('--- logs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
