/* 第 142 轮 · 探针 L：沿 −x 逐格打射线，量「摄像头最外 x」与「腕部最外 x」
 *   · 摄像头（走批次副本，工装67 原件被隐藏 —— 所以射线打 v.scene 里可见的批次）
 *     这里改为直接对「批次里落在区域内的三角面」打，避免整场景太慢：
 *     先把区域内的可见网格筛出来，再逐格对它们射线。
 *   · 判据：同一 (y,z) 格上，腕部最外 x > 摄像头最内 x ⇒ 沿 x 方向已经插进去了，深度 = 差值。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9726;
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

    /* 区域内可见网格（排除腕部自己的子树） */
    const R = new T.Box3(new T.Vector3(0.90, 2.46, 0.60), new T.Vector3(1.30, 2.92, 0.94));
    const wrist = v.root.getObjectByName('IRB_J4_WRIST');
    const inWrist = (o) => { let p = o; while (p) { if (p === wrist) return true; p = p.parent; } return false; };
    const camMeshes = [], wristMeshes = [];
    v.scene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const bb = new T.Box3().setFromObject(o);
      if (!bb.intersectsBox(R)) return;
      (inWrist(o) ? wristMeshes : camMeshes).push(o);
    });

    const ray = new T.Raycaster();
    const from = new T.Vector3(), dir = new T.Vector3(-1, 0, 0);
    const hitX = (objs, y, z) => {
      from.set(1.45, y, z); ray.set(from, dir); ray.far = 0.8;
      let best = null;
      for (const o of objs) {
        const hs = ray.intersectObject(o, false);
        if (hs.length && (best === null || hs[0].distance < best)) best = hs[0].distance;
      }
      return best === null ? null : 1.45 - best;
    };

    const rows = [];
    let worst = 0, worstAt = null, nOv = 0;
    for (let y = 2.52; y <= 2.86; y += 0.01) {
      let line = '';
      for (let z = 0.66; z <= 0.88; z += 0.01) {
        const c = hitX(camMeshes, y, z);
        const w = hitX(wristMeshes, y, z);
        if (c === null || w === null) { line += (w !== null ? 'w' : (c !== null ? 'c' : ' ')); continue; }
        const ov = w - c;      // >0：腕部外表面已经越过摄像头外表面
        if (ov > 0.002) { nOv++; if (ov > worst) { worst = ov; worstAt = { y: +y.toFixed(3), z: +z.toFixed(3), cam: +c.toFixed(3), wr: +w.toFixed(3) }; } line += '#'; }
        else if (ov > -0.01) line += '+';
        else line += '.';
      }
      rows.push({ y: +y.toFixed(2), line });
    }
    return { rows, nOv, worst: +(worst * 1000).toFixed(1), worstAt, nCam: camMeshes.length, nW: wristMeshes.length };
  });

  console.log(`区域内可见网格：摄像头侧 ${out.nCam} 个、腕部 ${out.nW} 个`);
  console.log(`沿 x 互相越过的格数 ${out.nOv}，最深 ${out.worst} mm @ ${JSON.stringify(out.worstAt)}`);
  console.log('  # = 腕部越过摄像头   + = 间隙<10mm   . = 有空隙   w/c = 只有一边');
  console.log('   y\\z   0.66 → 0.88（1cm/格）');
  out.rows.forEach(r => console.log(`  ${r.y.toFixed(2)}  ${r.line}`));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
