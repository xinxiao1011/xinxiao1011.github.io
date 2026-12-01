/* 第 142 轮 · 探针 P：在「腕部最近处」附近，逐件量「腕表面 → 该件表面」的最小距离
 *
 * 目的：把 probe142k 里那个 1.3 mm 的最近点（1.054, 2.593, 0.795）到底属于哪个部件钉死。
 * 做法：候选件 = 所有「可见、非 IRB_ 机器人本体、AABB 与腕心 0.6 m 盒相交」的 mesh；
 *       每个件按 6 mm 采样，和腕部 4 mm 点云做最近点；输出排序前几名 + 最近点坐标。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9730;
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

    function sample(mesh, step, world) {
      const g = mesh.geometry, pos = g.attributes.position, idx = g.index, m = mesh.matrixWorld;
      const nt = idx ? idx.count / 3 : pos.count / 3;
      const seen = new Set(), pts = [];
      const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
      const push = (p) => {
        const k = `${Math.round(p.x / step)},${Math.round(p.y / step)},${Math.round(p.z / step)}`;
        if (seen.has(k)) return; seen.add(k); pts.push(p.clone());
      };
      for (let t = 0; t < nt; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        A.fromBufferAttribute(pos, i0); B.fromBufferAttribute(pos, i1); C.fromBufferAttribute(pos, i2);
        if (world) { A.applyMatrix4(m); B.applyMatrix4(m); C.applyMatrix4(m); }
        push(A.clone()); push(B.clone()); push(C.clone());
        push(A.clone().add(B).multiplyScalar(0.5));
        push(B.clone().add(C).multiplyScalar(0.5));
        push(C.clone().add(A).multiplyScalar(0.5));
        push(A.clone().add(B).add(C).multiplyScalar(1 / 3));
      }
      return pts;
    }

    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    const w = v.root.getObjectByName('IRB_J4_WRIST');
    const wPts = sample(w, 0.004, true);
    const wc = a.rigs.J4.getWorldPosition(new T.Vector3());

    /* 候选：可见 + 非机器人 + AABB 落在腕心 0.5 m 内 */
    const near = new T.Box3(wc.clone().addScalar(-0.5), wc.clone().addScalar(0.5));
    const cands = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      let p = o, robot = false;
      while (p) { if (/^IRB_/.test(p.name || '')) { robot = true; break; } p = p.parent; }
      if (robot) return;
      const bb = new T.Box3().setFromObject(o);
      if (!bb.intersectsBox(near)) return;
      cands.push(o);
    });

    const rows = [];
    for (const o of cands) {
      const c = sample(o, 0.006, true);
      if (!c.length) continue;
      /* 粗筛：先按 AABB 距离排序，太远的跳过 */
      let best = 9, bp = null, wp = null;
      for (const cp of c) {
        /* 若该点已非常远（>0.3 m）就只做近似：用 AABB 粗判 */
        for (const q of wPts) {
          const d2 = (cp.x - q.x) ** 2 + (cp.y - q.y) ** 2 + (cp.z - q.z) ** 2;
          if (d2 < best) { best = d2; bp = cp; wp = q; }
        }
      }
      rows.push({
        name: o.name, cn: o.userData.cn || '', tris: o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3,
        d: +(Math.sqrt(best) * 1000).toFixed(1),
        at: bp ? [+bp.x.toFixed(3), +bp.y.toFixed(3), +bp.z.toFixed(3)] : null,
        wat: wp ? [+wp.x.toFixed(3), +wp.y.toFixed(3), +wp.z.toFixed(3)] : null,
      });
    }
    rows.sort((p, q) => p.d - q.d);
    return { rows: rows.slice(0, 10), nCand: cands.length, wc: wc.toArray().map(n => +n.toFixed(3)) };
  });

  console.log('腕心', JSON.stringify(out.wc), '候选', out.nCand);
  out.rows.forEach(r => console.log(`${String(r.d).padStart(7)} mm  ${r.name} | ${r.cn} | ${r.tris} tri | 该件最近点 ${JSON.stringify(r.at)} | 腕上点 ${JSON.stringify(r.wat)}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
