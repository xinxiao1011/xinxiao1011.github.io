/* 第 142 轮 · 探针 O：判定「摄像头支架插进腕部」到底是真穿透还是被遮挡
 *
 *   ① 先查腕部网格是否闭合（数边界边）—— 闭合才能用射线奇偶判内外；
 *   ② 取摄像头落在小区域里的顶点，逐点判是否在腕部实体内部（三方向多数表决）；
 *   ③ 对确实在内的点，量到腕部表面的最近距离 = 埋进去多深。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9729;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    const wrist = v.root.getObjectByName('IRB_J4_WRIST');

    /* ① 闭合性：边界边计数 */
    const g = wrist.geometry, pos = g.attributes.position, idx = g.index;
    const nt = idx ? idx.count / 3 : pos.count / 3;
    const edges = new Map();
    const key = (i, j) => i < j ? i + ',' + j : j + ',' + i;
    /** 按坐标量化找同位置顶点（不同索引的同点也要并到一起） */
    const qmap = new Map();
    const vid = new Int32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const k = `${Math.round(pos.getX(i) / 1e-5)},${Math.round(pos.getY(i) / 1e-5)},${Math.round(pos.getZ(i) / 1e-5)}`;
      if (!qmap.has(k)) qmap.set(k, i);
      vid[i] = qmap.get(k);
    }
    for (let t = 0; t < nt; t++) {
      const a0 = vid[idx ? idx.getX(t * 3) : t * 3], b0 = vid[idx ? idx.getX(t * 3 + 1) : t * 3 + 1], c0 = vid[idx ? idx.getX(t * 3 + 2) : t * 3 + 2];
      for (const [p, q] of [[a0, b0], [b0, c0], [c0, a0]]) {
        const k = key(p, q);
        edges.set(k, (edges.get(k) || 0) + 1);
      }
    }
    let boundary = 0;
    for (const n of edges.values()) if (n === 1) boundary++;

    /* ② 摄像头在该区域的顶点（非 IRB 的可见件） */
    const R = new T.Box3(new T.Vector3(0.90, 2.46, 0.66), new T.Vector3(1.26, 2.86, 0.90));
    const camVerts = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible || /^IRB_/.test(o.name)) return;
      const gg = o.geometry, pp = gg.attributes.position, ii = gg.index, m = o.matrixWorld;
      const n2 = ii ? ii.count / 3 : pp.count / 3;
      const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
      for (let t = 0; t < n2; t++) {
        const i0 = ii ? ii.getX(t * 3) : t * 3, i1 = ii ? ii.getX(t * 3 + 1) : t * 3 + 1, i2 = ii ? ii.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(pp, i0).applyMatrix4(m); B.fromBufferAttribute(pp, i1).applyMatrix4(m); C.fromBufferAttribute(pp, i2).applyMatrix4(m);
        if (R.containsPoint(A)) camVerts.push(A.clone());
        if (R.containsPoint(B)) camVerts.push(B.clone());
        if (R.containsPoint(C)) camVerts.push(C.clone());
      }
    });

    /* ③ 逐点判内外（三方向表决） */
    const ray = new T.Raycaster();
    const DIRS = [new T.Vector3(1, 0.017, 0.031).normalize(), new T.Vector3(0.02, 1, 0.03).normalize(), new T.Vector3(0.03, 0.021, 1).normalize()];
    const inside = (p) => {
      let votes = 0;
      for (const d of DIRS) { ray.set(p, d); ray.far = 5; if (ray.intersectObject(wrist, false).length % 2 === 1) votes++; }
      return votes >= 2;
    };
    const inPts = [];
    for (const p of camVerts) if (inside(p)) inPts.push(p);

    /* 深度：到腕部三角面的最近距离（只对在内的点算） */
    const wm = wrist.matrixWorld;
    const W = [];
    const tv = new T.Vector3();
    for (let i = 0; i < pos.count; i += 1) { tv.fromBufferAttribute(pos, i).applyMatrix4(wm); W.push([tv.x, tv.y, tv.z]); }
    const mt = [];
    for (let t = 0; t < nt; t++) mt.push([idx ? idx.getX(t * 3) : t * 3, idx ? idx.getX(t * 3 + 1) : t * 3 + 1, idx ? idx.getX(t * 3 + 2) : t * 3 + 2]);
    const dist = (p) => {
      let best = 1e9;
      for (const [i0, i1, i2] of mt) {
        const A = W[i0], B = W[i1], C = W[i2];
        /* 点-三角面距离（Ericson 的最近点算法，简化：取三顶点 + 重心最近，够粗测深度） */
        for (const q of [A, B, C]) {
          const d2 = (q[0] - p.x) ** 2 + (q[1] - p.y) ** 2 + (q[2] - p.z) ** 2;
          if (d2 < best) best = d2;
        }
      }
      return Math.sqrt(best);
    };
    let deepest = null;
    for (const p of inPts) {
      const d = dist(p);
      if (!deepest || d > deepest.d) deepest = { d, p: p.toArray().map(n => +n.toFixed(3)) };
    }
    return {
      tris: nt, verts: pos.count, boundary,
      camVerts: camVerts.length, inPts: inPts.length,
      deepest: deepest ? { d_mm: +(deepest.d * 1000).toFixed(1), at: deepest.p } : null,
      sample: inPts.slice(0, 6).map(p => p.toArray().map(n => +n.toFixed(3))),
    };
  });

  console.log(`腕部网格：${out.tris} 三角面 / ${out.verts} 顶点，边界边 ${out.boundary} 条 → ${out.boundary === 0 ? '闭合' : '**不闭合**（奇偶判定不可靠）'}`);
  console.log(`摄像头在该区域的顶点 ${out.camVerts} 个，其中落在腕部实体内部 ${out.inPts} 个`);
  console.log(`最深 ${JSON.stringify(out.deepest)}`);
  console.log('样本', JSON.stringify(out.sample));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
