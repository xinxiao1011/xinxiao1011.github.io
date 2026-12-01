/* 第 142 轮 · 探针 Y：摄像头安装座「绕立柱竖轴转位」的效果扫描
 *
 * 事实：这套东西是**悬臂**卡在立柱（x 1.150~1.190 / z 0.740~0.780）上的 ——
 *   probe142x 从 (1.05, 0.76) 垂直下打，2.581 的底座下面一直到 2.007 的带面都是空的，
 *   说明它不是站在横梁上，而是靠 +x 端夹持立柱悬出来 200 mm。
 * 所以「沿立柱上滑」和「绕立柱转位」都是它本来就能做的调节；上滑试过没用
 *   （腕部这侧近似竖直，y 2.86 处壳体仍在 x 1.05），转位才有量。
 *
 * 输出：转角 θ × 最小间距（θ 把悬臂从 −x 方向绕竖轴转开）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9745;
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
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1500));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;
    /* 把上移改回去（memory 里已经改过 viewer.js，这里按 −280 还原后再扫） */
    let src = null;
    v.scene.traverse(o => { if (o.isMesh && /结构铝/.test(o.name || '')) src = o; });
    const g = src.geometry, pos = g.attributes.position, idx = g.index;
    const ROI = { x0: 0.960, x1: 1.250, y0: 2.80, y1: 3.20, z0: 0.660, z1: 0.870 };  // 上移后的位置
    const back = new Set();
    for (let i = 0; i < idx.count; i += 3) {
      let ok = true;
      for (let k = 0; k < 3; k++) {
        const x = pos.getX(idx.getX(i + k)), y = pos.getY(idx.getX(i + k)), z = pos.getZ(idx.getX(i + k));
        if (x < ROI.x0 || x > ROI.x1 || y < ROI.y0 || y > ROI.y1 || z < ROI.z0 || z > ROI.z1) { ok = false; break; }
      }
      if (!ok) continue;
      for (let k = 0; k < 3; k++) back.add(idx.getX(i + k));
    }
    for (const i of back) pos.setY(i, pos.getY(i) - 0.280);
    pos.needsUpdate = true;
    g.computeBoundingBox(); g.computeBoundingSphere();

    /* 取这套安装座的三角面（原始位置），采样 */
    const BOX = { x0: 0.96, x1: 1.25, y0: 2.54, y1: 2.86, z0: 0.66, z1: 0.87 };
    const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3();
    const seen = new Set(), piece = [];
    const nt = idx.count / 3;
    for (let t = 0; t < nt; t++) {
      A.fromBufferAttribute(pos, idx.getX(t * 3));
      B.fromBufferAttribute(pos, idx.getX(t * 3 + 1));
      C.fromBufferAttribute(pos, idx.getX(t * 3 + 2));
      const inR = (p) => p.x > BOX.x0 && p.x < BOX.x1 && p.y > BOX.y0 && p.y < BOX.y1 && p.z > BOX.z0 && p.z < BOX.z1;
      if (!(inR(A) && inR(B) && inR(C))) continue;
      for (const p of [A.clone(), B.clone(), C.clone(), A.clone().add(B).multiplyScalar(0.5), A.clone().add(B).add(C).multiplyScalar(1 / 3)]) {
        const k = `${Math.round(p.x / 0.006)},${Math.round(p.y / 0.006)},${Math.round(p.z / 0.006)}`;
        if (seen.has(k)) continue; seen.add(k); piece.push(p);
      }
    }

    /* 腕部采样（第 2053 帧，流程一段 8，最差帧） */
    a.trigger();
    for (let i = 0; i < 2053; i++) a.update(1 / 60);
    v.scene.updateMatrixWorld(true);
    const w = v.root.getObjectByName('IRB_J4_WRIST');
    const wg = w.geometry, wp = wg.attributes.position, wi = wg.index, wm = w.matrixWorld;
    const wnt = wi.count / 3, wseen = new Set(), wrist = [];
    for (let t = 0; t < wnt; t++) {
      A.fromBufferAttribute(wp, wi.getX(t * 3)).applyMatrix4(wm);
      B.fromBufferAttribute(wp, wi.getX(t * 3 + 1)).applyMatrix4(wm);
      C.fromBufferAttribute(wp, wi.getX(t * 3 + 2)).applyMatrix4(wm);
      for (const p of [A.clone(), B.clone(), C.clone(), A.clone().add(B).multiplyScalar(0.5), A.clone().add(B).add(C).multiplyScalar(1 / 3)]) {
        const k = `${Math.round(p.x / 0.008)},${Math.round(p.y / 0.008)},${Math.round(p.z / 0.008)}`;
        if (wseen.has(k)) continue; wseen.add(k); wrist.push(p);
      }
    }

    /* 绕竖轴 (CX, CZ) 旋转 */
    const CX = 1.170, CZ = 0.760;
    const turn = (th) => {
      const c = Math.cos(th), s = Math.sin(th);
      return piece.map(p => new T.Vector3(CX + (p.x - CX) * c - (p.z - CZ) * s, p.y, CZ + (p.x - CX) * s + (p.z - CZ) * c));
    };
    const rows = [];
    for (const deg of [-120, -105, -90, -75, -60, -45, -30, -15, 0, 15, 30, 45, 60, 75, 90, 105, 120]) {
      const th = deg * Math.PI / 180;
      const pts = turn(th);
      let best = 9, at = null;
      for (const cp of pts) {
        for (const q of wrist) {
          const d2 = (cp.x - q.x) ** 2 + (cp.y - q.y) ** 2 + (cp.z - q.z) ** 2;
          if (d2 < best) { best = d2; at = cp; }
        }
      }
      rows.push({ deg, d: +(Math.sqrt(best) * 1000).toFixed(1), at: at ? [+at.x.toFixed(3), +at.y.toFixed(3), +at.z.toFixed(3)] : null });
    }
    return { rows, nPiece: piece.length, nW: wrist.length };
  });

  console.log('安装座采样', out.nPiece, '腕部采样', out.nW);
  out.rows.forEach(r => console.log(`  θ=${String(r.deg).padStart(5)}°   ${String(r.d).padStart(7)} mm   @ ${JSON.stringify(r.at)}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
