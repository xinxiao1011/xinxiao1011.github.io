/* 第 142 轮 · 探针 S：逐件判「腕部表面点是否在该件实体内部」+ 穿入深度
 *
 * 为什么还要这一步：probe142r 的「最小面间距」只能说明两个面贴住了（0.3~0.5 mm），
 * 但看不出「插进去多少」—— 如果一个点整个在实体里面，它到表面的最近距离仍然是正数。
 *
 * 做法：对腕部每个采样点，沿 ±x / ±y / ±z 六个方向打射线，数与自己所在实体的交叉次数：
 *   奇数 = 在里面（标准奇偶法）。在里面的话，用「六向首个命中距离的最小值」当穿入深度
 *   （对长方体/型材这种凸壳正好是到最近面的距离）。
 * 输出：逐件的「内部点数 / 最大穿入深度 / 位置」。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9733;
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
    for (let i = 0; i < 2022; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    const w = v.root.getObjectByName('IRB_J4_WRIST');
    /* 腕部采样（8 mm） */
    const g = w.geometry, pos = g.attributes.position, idx = g.index, m = w.matrixWorld;
    const nt = idx ? idx.count / 3 : pos.count / 3;
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    const seen = new Set(), pts = [];
    for (let t = 0; t < nt; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      A.fromBufferAttribute(pos, i0).applyMatrix4(m);
      B.fromBufferAttribute(pos, i1).applyMatrix4(m);
      C.fromBufferAttribute(pos, i2).applyMatrix4(m);
      for (const p of [A.clone(), B.clone(), C.clone(), A.clone().add(B).multiplyScalar(0.5), A.clone().add(B).add(C).multiplyScalar(1 / 3)]) {
        const k = `${Math.round(p.x / 0.008)},${Math.round(p.y / 0.008)},${Math.round(p.z / 0.008)}`;
        if (seen.has(k)) continue; seen.add(k); pts.push(p);
      }
    }
    /* 只留 x>0.9 那一带（贴近支架的点），省时间 */
    const near = pts.filter(p => p.x > 0.90 && p.y > 2.45 && p.y < 2.95);

    /* 候选件 */
    const ROI = new T.Box3(new T.Vector3(0.90, 2.45, 0.55), new T.Vector3(1.30, 2.95, 1.00));
    const cands = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      let p = o, robot = false;
      while (p) { if (/^IRB_/.test(p.name || '')) { robot = true; break; } p = p.parent; }
      if (robot) return;
      const bb = new T.Box3().setFromObject(o);
      if (!bb.intersectsBox(ROI)) return;
      cands.push({ o, bb });
    });

    const rc = new T.Raycaster();
    const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const res = [];
    for (const { o, bb } of cands) {
      let inside = 0, depth = 0, at = null;
      for (const p of near) {
        if (!bb.containsPoint(p)) continue;
        let votes = 0, exitD = 9;
        for (const d of dirs) {
          rc.set(p, new T.Vector3(...d));
          rc.far = 1.2;
          const hs = rc.intersectObject(o, false);
          if (!hs.length) continue;
          votes++;
          exitD = Math.min(exitD, hs[0].distance);
        }
        /* 只有六个方向都打出交叉、且交叉次数为奇数才判「内部」；薄壁型材会缺方向，用多数票 */
        let hits = 0;
        for (const d of dirs) {
          rc.set(p, new T.Vector3(...d)); rc.far = 1.2;
          const hs = rc.intersectObject(o, false);
          hits += hs.length;
        }
        if (hits >= 3 && hits % 2 === 1) {
          inside++;
          if (exitD < 9 && exitD > depth) { depth = exitD; at = [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]; }
        }
      }
      if (inside) res.push({ name: o.name, cn: o.userData.cn || '', n: inside, depth: +(depth * 1000).toFixed(1), at, tris: o.geometry.index ? o.geometry.index.count / 3 : 0 });
    }
    res.sort((p, q) => q.depth - p.depth);
    return { nNear: near.length, res, tcp: a.gripPoint().toArray().map(n => +n.toFixed(3)) };
  });

  console.log('腕部近区采样点', out.nNear, ' TCP', JSON.stringify(out.tcp));
  if (!out.res.length) console.log('没有任何腕部点落在实体内部（说明只是贴面，不是穿入）');
  out.res.forEach(r => console.log(`穿入 ${String(r.depth).padStart(6)} mm  ${r.name} | ${r.cn} | ${r.n} 点 | ${r.tris} tri | 最深点 ${JSON.stringify(r.at)}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
