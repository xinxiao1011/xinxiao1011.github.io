/* round119_clusters.js —— 把摄像头（工装67）按连通性拆成几块实体，打印各自 AABB
 * 目的：拿到「镜头筒 / 安装板 / 立柱 / 支架」的准确盒子，后面用它做逐帧快速净空计算。
 */
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs'), os = require('os');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin', PORT = 9565;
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
  let b = null;
  try {
    await new Promise((r, j) => { server.on('error', j); server.listen(PORT, r); });
    b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, userDataDir: path.join(os.tmpdir(), 'wb_cl_' + Date.now()), args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
    const pg = await b.newPage();
    await pg.setViewport({ width: 900, height: 700 });
    await pg.goto('http://127.0.0.1:' + PORT + '/index.html?v=' + Date.now(), { waitUntil: 'load' });
    await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
    await wait(700);

    const out = await pg.evaluate(() => {
      const T = window.__THREE, v = window.__twin;
      v.scene.updateMatrixWorld(true);
      const tris = [];
      v.scene.traverse(o => {
        if (!o.isMesh || o.name !== '工作台_工装67' || !o.geometry) return;
        const pos = o.geometry.attributes.position, idx = o.geometry.index, m = o.matrixWorld, p = new T.Vector3();
        const n = idx ? idx.count : pos.count;
        for (let i = 0; i < n; i += 3) {
          const a = idx ? idx.getX(i) : i, bb = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
          tris.push([
            p.fromBufferAttribute(pos, a).applyMatrix4(m).toArray().slice(),
            p.fromBufferAttribute(pos, bb).applyMatrix4(m).toArray().slice(),
            p.fromBufferAttribute(pos, c).applyMatrix4(m).toArray().slice(),
          ]);
        }
      });

      /* 顶点按 1 mm 量化后做并查集 → 连通分量 */
      const key = p => [Math.round(p[0] * 1000), Math.round(p[1] * 1000), Math.round(p[2] * 1000)].join(',');
      const parent = new Map();
      const find = a => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
      const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
      for (const t of tris) for (const p of t) { const k = key(p); if (!parent.has(k)) parent.set(k, k); }
      for (const t of tris) { const k0 = key(t[0]); union(k0, key(t[1])); union(k0, key(t[2])); }
      const groups = new Map();
      for (const t of tris) {
        const r = find(key(t[0]));
        if (!groups.has(r)) groups.set(r, { tris: 0, bb: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] });
        const g = groups.get(r);
        g.tris++;
        for (const p of t) for (let k = 0; k < 3; k++) { if (p[k] < g.bb[k]) g.bb[k] = p[k]; if (p[k] > g.bb[3 + k]) g.bb[3 + k] = p[k]; }
      }
      const arr = [...groups.values()].sort((a, b) => b.tris - a.tris);
      const L = ['连通分量 ' + arr.length + ' 个（按三角面数排序，只列前 12）'];
      for (const g of arr.slice(0, 12)) {
        const [x0, y0, z0, x1, y1, z1] = g.bb;
        L.push(`  tri=${String(g.tris).padStart(4)}  x ${x0.toFixed(3)}~${x1.toFixed(3)}  y ${y0.toFixed(3)}~${y1.toFixed(3)}  z ${z0.toFixed(3)}~${z1.toFixed(3)}   尺寸 ${((x1 - x0) * 1000).toFixed(0)}×${((y1 - y0) * 1000).toFixed(0)}×${((z1 - z0) * 1000).toFixed(0)} mm`);
      }
      return L.join('\n');
    });

    console.log(out);
  } catch (e) { console.error('FAIL:', e && e.message); }
  finally { try { if (b) await b.close(); } catch (e) { } try { server.close(); } catch (e) { } }
})();
