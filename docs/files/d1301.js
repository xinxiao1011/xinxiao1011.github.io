/* 第 142 轮 · 探针 C：窄相位（真穿模深度）
 *
 * AABB 太粗（摄像头立柱的 AABB 是 0.55×1.46×0.36，腕部几乎总有交集），
 * 所以这里做两件事：
 *   ① 把摄像头1 的三角面按空间连通性聚成几簇，看清它到底由「立柱 / 横臂 / 镜头 / 底座」哪几块组成；
 *   ② 对候选帧做点-面窄相位：腕部顶点落进摄像头网格内部的，算穿入深度（到摄像头表面的最近距离）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9714;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

const FRAMES = [1907, 2013, 2091, 2479, 4753, 6456, 13937, 24594, 27179, 29335, 30290];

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

  const out = await pg.evaluate((FRAMES) => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    const cam = v.root.getObjectByName('工作台_工装67');

    /* ---------- ① 摄像头三角面按「顶点空间连通」聚簇 ---------- */
    cam.updateMatrixWorld(true);
    const cpos = cam.geometry.attributes.position;
    const cidx = cam.geometry.index;
    const cw = [];                       // 世界坐标顶点
    const tmp = new T.Vector3();
    for (let i = 0; i < cpos.count; i++) {
      tmp.fromBufferAttribute(cpos, i).applyMatrix4(cam.matrixWorld);
      cw.push([tmp.x, tmp.y, tmp.z]);
    }
    const nt = cidx ? cidx.count / 3 : cpos.count / 3;
    const tri = [];
    for (let t = 0; t < nt; t++) {
      const i0 = cidx ? cidx.getX(t * 3) : t * 3;
      const i1 = cidx ? cidx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = cidx ? cidx.getX(t * 3 + 2) : t * 3 + 2;
      tri.push([i0, i1, i2]);
    }

    /* 顶点按 5 mm 网格量化后并查集合并（同位置不同索引也能粘上） */
    const key = (p) => `${Math.round(p[0] / 0.005)},${Math.round(p[1] / 0.005)},${Math.round(p[2] / 0.005)}`;
    const map = new Map();
    for (let i = 0; i < cw.length; i++) {
      const k = key(cw[i]);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(i);
    }
    const par = cw.map((_, i) => i);
    const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const uni = (x, y) => { x = find(x); y = find(y); if (x !== y) par[x] = y; };
    for (const list of map.values()) for (let i = 1; i < list.length; i++) uni(list[0], list[i]);
    for (const [i0, i1, i2] of tri) { uni(i0, i1); uni(i1, i2); }

    const clusters = new Map();
    for (let i = 0; i < cw.length; i++) {
      const r = find(i);
      if (!clusters.has(r)) clusters.set(r, []);
      clusters.get(r).push(cw[i]);
    }
    const cl = [...clusters.values()].map(pts => {
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (const p of pts) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); }
      return { n: pts.length, min: mn.map(x => +x.toFixed(3)), max: mx.map(x => +x.toFixed(3)) };
    }).sort((A, B) => B.n - A.n);

    /* ---------- ② 窄相位工具 ---------- */
    const ray = new T.Raycaster();
    ray.firstHitOnly = false;
    const DIR = new T.Vector3(0.9982, 0.0164, 0.0564).normalize();

    const insideCam = (p) => {
      ray.set(p, DIR); ray.far = 5;
      const hs = ray.intersectObject(cam, false);
      return hs.length % 2 === 1;
    };
    const distToCam = (p) => {
      /* 点到摄像头三角面的最近距离（1562 面，直接暴力） */
      let best = 1e9;
      const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
      const AB = new T.Vector3(), AC = new T.Vector3(), AP = new T.Vector3(), BP = new T.Vector3(), CP = new T.Vector3();
      const N = new T.Vector3(), Q = new T.Vector3();
      const triPoint = (a0, b0, c0, p) => {
        A.fromArray(cw[a0]); B.fromArray(cw[b0]); C.fromArray(cw[c0]);
        AB.subVectors(B, A); AC.subVectors(C, A); AP.subVectors(p, A);
        const d1 = AB.dot(AP), d2 = AC.dot(AP);
        if (d1 <= 0 && d2 <= 0) return p.distanceTo(A);
        BP.subVectors(p, B);
        const d3 = AB.dot(BP), d4 = AC.dot(BP);
        if (d3 >= 0 && d4 <= d3) return p.distanceTo(B);
        const vc = d1 * d4 - d3 * d2;
        if (vc <= 0 && d1 >= 0 && d3 <= 0) { const vv = d1 / (d1 - d3); Q.copy(A).addScaledVector(AB, vv); return p.distanceTo(Q); }
        CP.subVectors(p, C);
        const d5 = AB.dot(CP), d6 = AC.dot(CP);
        if (d6 >= 0 && d5 <= d6) return p.distanceTo(C);
        const vb = d5 * d2 - d1 * d6;
        if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); Q.copy(A).addScaledVector(AC, w); return p.distanceTo(Q); }
        const va = d3 * d6 - d5 * d4;
        if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); Q.copy(B).addScaledVector(C.clone().sub(B), w); return p.distanceTo(Q); }
        const den = 1 / (va + vb + vc);
        const vv = vb * den, ww = vc * den;
        Q.copy(A).addScaledVector(AB, vv).addScaledVector(AC, ww);
        return p.distanceTo(Q);
      };
      for (const [i0, i1, i2] of tri) {
        const d = triPoint(i0, i1, i2, p);
        if (d < best) best = d;
      }
      return best;
    };

    /* 腕部顶点（世界）—— 只取参与动画的原件，跳过 BATCH_ 副本 */
    const j4 = v.root.getObjectByName('IRB_J4_WRIST');
    const wristMeshes = [];
    j4.traverse(o => { if (o.isMesh && !/^BATCH_/.test(o.name)) wristMeshes.push(o); });

    a.trigger();
    let cur = 0;
    const res = [];
    for (const f of FRAMES) {
      for (let i = 0; i < f - cur; i++) a.update(1 / 60);
      cur = f;
      v.scene.updateMatrixWorld(true);

      const camBB = new T.Box3().setFromObject(cam);
      const hits = [];
      for (const m of wristMeshes) {
        const pos = m.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 240));   // 每件最多 240 个采样点
        for (let i = 0; i < pos.count; i += step) {
          tmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (tmp.x < camBB.min.x || tmp.x > camBB.max.x) continue;
          if (tmp.y < camBB.min.y || tmp.y > camBB.max.y) continue;
          if (tmp.z < camBB.min.z || tmp.z > camBB.max.z) continue;
          if (!insideCam(tmp)) continue;
          hits.push({ p: tmp.clone(), m: m.name });
        }
      }
      hits.sort((A, B) => 0);      // 先占位，深度后面只算最深的一批
      let deepest = null;
      for (const h of hits) {
        const d = distToCam(h.p);
        if (!deepest || d > deepest.d) deepest = { d, p: h.p.clone(), m: h.m };
      }
      /* 只算最深 12 个点的深度，避免 1 万次暴力距离开销 */
      const w = v.root.getObjectByName('IRB_J4_WRIST');
      const wb = new T.Box3().setFromObject(w);
      res.push({
        f, stage: a.stage + 1, seg: a.seg, inCam: hits.length,
        maxDepth_mm: deepest ? +(deepest.d * 1000).toFixed(1) : 0,
        at: deepest ? deepest.p.toArray().map(n => +n.toFixed(4)) : null,
        part: deepest ? deepest.m : null,
        wristBB: [wb.min.toArray().map(n => +n.toFixed(3)), wb.max.toArray().map(n => +n.toFixed(3))],
      });
    }
    return { clusters: cl, res };
  }, FRAMES);

  console.log('摄像头1 三角面聚簇（世界坐标）：');
  out.clusters.forEach((c, i) => console.log(`  簇${i} 点${c.n}  min=${JSON.stringify(c.min)} max=${JSON.stringify(c.max)}`));
  console.log('\n窄相位：');
  out.res.forEach(r => console.log(`  帧${r.f} 流程${r.stage}/段${r.seg} 入内点=${r.inCam} 最深=${r.maxDepth_mm}mm 件=${r.part} at=${JSON.stringify(r.at)}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
