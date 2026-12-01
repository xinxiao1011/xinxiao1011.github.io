// 第 99+ 轮：HMI 重建前的现状勘察
// 1) 工作台_工装71（HMI 控制台）的世界包围盒、顶点数
// 2) 它的连通域拆分（判断右侧 3 颗旋钮能否单独摘掉）
// 3) HMI_PANEL 当前的正交基 / 位置 / 尺寸
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9241, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9241/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, L = [];
    const f = n => (+n).toFixed(4);

    // ---- 1) 工装71 包围盒
    const names = ['工作台_工装71', 'HMI_PANEL'];
    for (const nm of names) {
      const o = v.root.getObjectByName(nm);
      if (!o) { L.push(`${nm}: 未找到`); continue; }
      o.updateWorldMatrix(true, false);
      const bx = new THREE.Box3().setFromObject(o);
      const nv = o.geometry ? o.geometry.attributes.position.count : (o.children.length + ' 个子件');
      L.push(`### ${nm}  顶点=${nv}  type=${o.type}`);
      L.push(`  bbox x[${f(bx.min.x)},${f(bx.max.x)}] y[${f(bx.min.y)},${f(bx.max.y)}] z[${f(bx.min.z)},${f(bx.max.z)}]`);
      L.push(`  尺寸 ${f(bx.max.x - bx.min.x)} × ${f(bx.max.y - bx.min.y)} × ${f(bx.max.z - bx.min.z)}`);
      if (nm === 'HMI_PANEL') {
        const e = new THREE.Euler().setFromQuaternion(o.quaternion);
        L.push(`  pos=${o.position.toArray().map(f)}  quat=${o.quaternion.toArray().map(f)}`);
        for (const ax of [['X', 1, 0, 0], ['Y', 0, 1, 0], ['Z', 0, 0, 1]]) {
          const d = new THREE.Vector3(ax[1], ax[2], ax[3]).applyQuaternion(o.quaternion);
          L.push(`  局部${ax[0]} → 世界 (${f(d.x)}, ${f(d.y)}, ${f(d.z)})`);
        }
        const kids = [];
        o.children.forEach(c => kids.push(`${c.name || c.type}(${c.geometry ? c.geometry.type : ''})`));
        L.push(`  子件: ${kids.join(', ')}`);
      }
    }

    // ---- 2) 工装71 连通域
    const o = v.root.getObjectByName('工作台_工装71');
    if (o && o.geometry) {
      o.updateWorldMatrix(true, false);
      const mw = o.matrixWorld;
      const geo = o.geometry, pos = geo.attributes.position, idx = geo.index;
      const nTri = idx ? idx.count / 3 : pos.count / 3;
      L.push(`\n### 工装71 连通域拆分（三角形 ${nTri}）`);
      // 顶点焊接（1e-5 精度量化）
      const key = (x, y, z) => `${Math.round(x * 1e4)}_${Math.round(y * 1e4)}_${Math.round(z * 1e4)}`;
      const wid = new Map(); const wIdx = new Int32Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        const k = key(pos.getX(i), pos.getY(i), pos.getZ(i));
        if (!wid.has(k)) wid.set(k, wid.size);
        wIdx[i] = wid.get(k);
      }
      const W = wid.size;
      const par = new Int32Array(W); for (let i = 0; i < W; i++) par[i] = i;
      const find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
      const uni = (a, c) => { a = find(a); c = find(c); if (a !== c) par[a] = c; };
      const tri = i => [idx ? idx.getX(i * 3) : i * 3, idx ? idx.getX(i * 3 + 1) : i * 3 + 1, idx ? idx.getX(i * 3 + 2) : i * 3 + 2];
      for (let t = 0; t < nTri; t++) { const [a, b2, c] = tri(t); uni(wIdx[a], wIdx[b2]); uni(wIdx[b2], wIdx[c]); }
      const grp = new Map();
      for (let t = 0; t < nTri; t++) { const [a] = tri(t); const r = find(wIdx[a]); if (!grp.has(r)) grp.set(r, { n: 0, mnx: 1e9, mxx: -1e9, mny: 1e9, mxy: -1e9, mnz: 1e9, mxz: -1e9 }); grp.get(r).n++; }
      const vv = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        const r = find(wIdx[i]); const g = grp.get(r); if (!g) continue;
        vv.fromBufferAttribute(pos, i).applyMatrix4(mw);
        g.mnx = Math.min(g.mnx, vv.x); g.mxx = Math.max(g.mxx, vv.x);
        g.mny = Math.min(g.mny, vv.y); g.mxy = Math.max(g.mxy, vv.y);
        g.mnz = Math.min(g.mnz, vv.z); g.mxz = Math.max(g.mxz, vv.z);
      }
      const arr = [...grp.values()].sort((p, q) => q.n - p.n);
      L.push(`连通域 ${arr.length} 个（按面数降序，取前 12）`);
      arr.slice(0, 12).forEach((g, i) => {
        L.push(`  #${i} 面=${g.n}  x[${f(g.mnx)},${f(g.mxx)}] y[${f(g.mny)},${f(g.mxy)}] z[${f(g.mnz)},${f(g.mxz)}]  Δ=${f(g.mxx - g.mnx)}×${f(g.mxy - g.mny)}×${f(g.mxz - g.mnz)}`);
      });
      // 局部系里靠前的、size 小的连通域 = 旋钮候选
      L.push(`--- 小件（Δ 均 < 0.15 m）候选 ---`);
      arr.filter(g => (g.mxx - g.mnx) < 0.15 && (g.mxy - g.mny) < 0.15 && (g.mxz - g.mnz) < 0.15)
        .forEach((g, i) => L.push(`  s#${i} 面=${g.n} 中心(${f((g.mnx + g.mxx) / 2)},${f((g.mny + g.mxy) / 2)},${f((g.mnz + g.mxz) / 2)})`));
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
