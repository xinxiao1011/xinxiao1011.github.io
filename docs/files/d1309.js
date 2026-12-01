/* 第 142 轮 · 探针 K：腕部 ↔ 摄像头1 的「最小面间距」随「抬升量 / 俯仰角」的变化
 *
 * 为什么不用穿透深度而用最小间距：
 *   摄像头是「立柱 + 悬臂板」的薄壁组合，射线奇偶（内外判定）在开口薄壳上不可靠；
 *   而「两张曲面之间的最小距离」不依赖内外判定 —— 间距 > 0 就是真的没碰上。
 *
 * 做法：
 *   · 摄像头（工作台_工装67）三角面按 4 mm 栅格采样成世界点云（静态，只算一次）；
 *   · 腕部网格按 4 mm 采样成**局部**点云，每次候选姿态只换矩阵；
 *   · 20 mm 体素网格加速最近点查询。
 *   · 候选姿态：① 纯抬升 Δy（工具轴仍竖直，腕部只是整体上移，姿态不变）
 *               ② 绕 TCP 在小臂平面内俯仰 θ（腕部中心向 −x/−z 摆开）
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9724;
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
    const w = v.root.getObjectByName('IRB_J4_WRIST');
    const cam = v.root.getObjectByName('工作台_工装67');

    /* ---- 采样：三角面重心 + 边中点，栅格去重（4 mm） ---- */
    function sampleMesh(mesh, world, step) {
      const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
      const m = mesh.matrixWorld;
      const nt = idx ? idx.count / 3 : pos.count / 3;
      const seen = new Set(), pts = [];
      const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
      const push = (p) => {
        const k = `${Math.round(p.x / step)},${Math.round(p.y / step)},${Math.round(p.z / step)}`;
        if (seen.has(k)) return;
        seen.add(k);
        pts.push(p.clone());          // world=true 时 A/B/C 已乘过 matrixWorld；false 时本就是局部坐标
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

    const camPts = sampleMesh(cam, true, 0.004);
    const wLocalPts = sampleMesh(w, false, 0.004);
    const wMat0 = w.matrixWorld.clone();

    /* 摄像头点云网格 */
    const CELL = 0.02;
    const grid = new Map();
    const gk = (x, y, z) => `${x},${y},${z}`;
    for (const p of camPts) {
      const k = gk(Math.floor(p.x / CELL), Math.floor(p.y / CELL), Math.floor(p.z / CELL));
      let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); }
      arr.push(p);
    }

    const tmp = new T.Vector3();
    function clearance(mat) {
      let best = 9, bx = null, by = null, bz = null;
      for (const lp of wLocalPts) {
        tmp.copy(lp).applyMatrix4(mat);
        const cx = Math.floor(tmp.x / CELL), cy = Math.floor(tmp.y / CELL), cz = Math.floor(tmp.z / CELL);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const arr = grid.get(gk(cx + dx, cy + dy, cz + dz));
          if (!arr) continue;
          for (const cp of arr) {
            const d2 = (cp.x - tmp.x) ** 2 + (cp.y - tmp.y) ** 2 + (cp.z - tmp.z) ** 2;
            if (d2 < best) { best = d2; bx = cp.x; by = cp.y; bz = cp.z; }
          }
        }
      }
      return { d: +(Math.sqrt(best) * 1000).toFixed(1), at: bx === null ? null : [+bx.toFixed(3), +by.toFixed(3), +bz.toFixed(3)] };
    }

    /* TCP（爪口中心）与腕心 */
    const tcp = a.gripPoint().clone();
    const wc = a.rigs.J4.getWorldPosition(new T.Vector3());

    const rows = [];

    /* ① 纯抬升 */
    for (const dy of [0, 0.02, 0.04, 0.06, 0.08, 0.10, 0.12, 0.15, 0.18, 0.21, 0.24]) {
      const m = wMat0.clone().premultiply(new T.Matrix4().makeTranslation(0, dy, 0));
      rows.push({ kind: 'rise', v: dy, ...clearance(m) });
    }

    /* ② 绕 TCP 在小臂平面内俯仰（腕心向 −x/−z 摆开；u 为基座→TCP 的水平方向） */
    const base = a.rigs.J1.getWorldPosition(new T.Vector3());
    const u = new T.Vector2(tcp.x - base.x, tcp.z - base.z).normalize();   // 水平「推远」方向
    for (const deg of [0, 2, 4, 6, 8, 10, 12, 14]) {
      const th = deg * Math.PI / 180;
      /* 绕 TCP、轴 = u × ŷ 的旋转，让腕心沿 −u 方向后退 */
      const axis = new T.Vector3(u.y, 0, -u.x).normalize();     // 与 u 水平垂直
      const m = new T.Matrix4().makeTranslation(-tcp.x, -tcp.y, -tcp.z);
      const rot = new T.Matrix4().makeRotationAxis(axis, -th);
      const back = new T.Matrix4().makeTranslation(tcp.x, tcp.y, tcp.z);
      const mat = new T.Matrix4().copy(back).multiply(rot).multiply(m).multiply(wMat0);
      rows.push({ kind: 'tilt', v: deg, ...clearance(mat) });
    }

    return { rows, tcp: tcp.toArray().map(n => +n.toFixed(3)), wc: wc.toArray().map(n => +n.toFixed(3)), nCam: camPts.length, nW: wLocalPts.length };
  });

  console.log('TCP', JSON.stringify(out.tcp), '腕心', JSON.stringify(out.wc), '点云', out.nCam, '/', out.nW);
  console.log('\n抬升：');
  out.rows.filter(r => r.kind === 'rise').forEach(r => console.log(`  Δy=${(r.v * 1000).toFixed(0).padStart(3)} mm  最小间距 ${String(r.d).padStart(6)} mm  @ ${JSON.stringify(r.at)}`));
  console.log('\n俯仰（腕心向后摆）：');
  out.rows.filter(r => r.kind === 'tilt').forEach(r => console.log(`  θ=${String(r.v).padStart(2)}°  最小间距 ${String(r.d).padStart(6)} mm  @ ${JSON.stringify(r.at)}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
