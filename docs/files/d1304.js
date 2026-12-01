/* 第 142 轮 · 探针 F：把「腕部 ∩ 摄像头1」的相交区量准
 *   · 用腕部全部顶点（不抽样）做点在体内判定
 *   · 统计相交点的包围盒 / 数量 / 最深点 / 最近面法向
 *   · 同时反过来用摄像头顶点判是否在腕部体内（看是不是互相咬）
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9718;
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
    const cam = v.root.getObjectByName('工作台_工装67');
    const wrist = v.root.getObjectByName('IRB_J4_WRIST');

    a.trigger();
    for (let i = 0; i < 2013; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);

    const ray = new T.Raycaster();
    const DIRS = [new T.Vector3(1, 0.017, 0.031).normalize(), new T.Vector3(0.02, 1, 0.03).normalize()];
    const inside = (p, obj) => {
      let votes = 0;
      for (const d of DIRS) { ray.set(p, d); ray.far = 6; if (ray.intersectObject(obj, false).length % 2 === 1) votes++; }
      return votes === 2;
    };

    const collect = (mesh) => {
      const pos = mesh.geometry.attributes.position, arr = [];
      const t = new T.Vector3();
      for (let i = 0; i < pos.count; i++) { t.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); arr.push(t.clone()); }
      return arr;
    };

    const wPts = collect(wrist);
    const camBB = new T.Box3().setFromObject(cam);

    /* 腕部点落进摄像头体内 */
    const inW = [];
    for (const p of wPts) {
      if (!camBB.containsPoint(p)) continue;
      if (inside(p, cam)) inW.push(p);
    }
    /* 摄像头点落进腕部体内 */
    const cPts = collect(cam);
    const wBB = new T.Box3().setFromObject(wrist);
    const inC = [];
    for (const p of cPts) {
      if (!wBB.containsPoint(p)) continue;
      if (inside(p, wrist)) inC.push(p);
    }

    const bbox = (pts) => {
      if (!pts.length) return null;
      const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (const p of pts) { const q = [p.x, p.y, p.z]; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], q[k]); mx[k] = Math.max(mx[k], q[k]); } }
      return { min: mn.map(x => +(x * 1000).toFixed(1)), max: mx.map(x => +(x * 1000).toFixed(1)), n: pts.length };
    };

    /* 摄像头在 y 2.50~2.70 的实体轮廓：从 +x 和 -z 打射线扫 */
    const prof = [];
    for (let y = 2.48; y <= 2.72; y += 0.02) {
      const row = { y: +y.toFixed(3) };
      /* 沿 -x 从 x=1.40 打，记录命中点（该高度上摄像头在 x 方向的最外表面） */
      for (const [tag, o, d] of [['x', [1.40, y, 0.760], [-1, 0, 0]], ['z', [1.046, y, 1.30], [0, 0, -1]]]) {
        ray.set(new T.Vector3(...o), new T.Vector3(...d).normalize()); ray.far = 2;
        const hs = ray.intersectObject(cam, false);
        row[tag] = hs.slice(0, 3).map(h => +h.point[tag].toFixed(3));
      }
      prof.push(row);
    }

    return { infl: bbox(inW), inCam: bbox(inC), camBB: [camBB.min.toArray(), camBB.max.toArray()], prof };
  });

  console.log('腕部点落在摄像头体内：', JSON.stringify(out.infl));
  console.log('摄像头点落在腕部体内：', JSON.stringify(out.inCam));
  console.log('摄像头 AABB', JSON.stringify(out.camBB));
  console.log('摄像头轮廓（沿 -x / -z 射线首个命中）：');
  out.prof.forEach(r => console.log(`  y=${r.y}  x命中=${JSON.stringify(r.x)}  z命中=${JSON.stringify(r.z)}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
