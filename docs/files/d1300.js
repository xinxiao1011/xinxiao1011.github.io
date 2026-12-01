/* 第 142 轮 · 探针 B：全流程扫「腕部 ↔ 摄像头1」的包围盒重叠窗口
 *
 * 思路：先用便宜的 AABB 粗筛（Box3.setFromObject 用缓存 geometry.boundingBox，
 * 每帧只做矩阵变换），把 3.6 万帧里真正可能碰上的窗口挑出来，
 * 再对候选帧做窄相位（点-面距离 / 射线奇偶）。
 *
 * 输出：每个连续重叠窗口的「流程/段/局部进度 + 三轴重叠量」。
 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9711;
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

  const res = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, a = v.flowAction;

    /* 摄像头1：单个 mesh */
    const cam = v.root.getObjectByName('工作台_工装67') || v.scene.getObjectByName('工作台_工装67');
    const camBB = new T.Box3().setFromObject(cam);

    /* 腕部集合：RIG_J4 子树里所有 mesh（含 J6 法兰与夹爪） */
    let j4 = null;
    v.root.traverse(o => { if (!j4 && o.name === 'IRB_J4_WRIST') j4 = o; });
    const wrists = [];
    (j4 || v.root).traverse(o => { if (o.isMesh) wrists.push(o); });

    const wbb = wrists.map(() => new T.Box3());
    const rows = [];
    let frames = 0, guard = 0;
    const segsSeen = [];

    a.trigger();
    while (a.active && guard < 60000) {
      a.update(1 / 60); guard++; frames++;
      v.scene.updateMatrixWorld(true);

      let best = null;
      for (let i = 0; i < wrists.length; i++) {
        wbb[i].setFromObject(wrists[i]);
        const ix = Math.min(wbb[i].max.x, camBB.max.x) - Math.max(wbb[i].min.x, camBB.min.x);
        const iy = Math.min(wbb[i].max.y, camBB.max.y) - Math.max(wbb[i].min.y, camBB.min.y);
        const iz = Math.min(wbb[i].max.z, camBB.max.z) - Math.max(wbb[i].min.z, camBB.min.z);
        if (ix <= 0 || iy <= 0 || iz <= 0) continue;
        const vol = ix * iy * iz;
        if (!best || vol > best.vol) best = { vol, ix, iy, iz, name: wrists[i].name, i };
      }
      if (best) {
        rows.push({
          f: frames, stage: a.stage + 1, seg: a.seg, local: +a.segLocal?.toFixed?.(4) || null,
          name: best.name,
          ov: [+(best.ix * 1000).toFixed(1), +(best.iy * 1000).toFixed(1), +(best.iz * 1000).toFixed(1)],
          vol: +(best.vol * 1e6).toFixed(2),
          tool: a.tool ? a.tool.getWorldPosition(new T.Vector3()).toArray().map(n => +n.toFixed(4)) : null,
        });
      }
    }
    return { frames, rows, camBB: [camBB.min.toArray(), camBB.max.toArray()] };
  });

  console.log('总帧数', res.frames, '摄像头1 AABB', JSON.stringify(res.camBB));
  console.log('重叠帧数', res.rows.length);
  /* 按连续性分段打印 */
  let prev = null, cur = null;
  const windows = [];
  for (const r of res.rows) {
    if (!prev || r.f - prev.f > 1) { cur = { from: r, to: r, max: r, n: 0 }; windows.push(cur); }
    cur.to = r; cur.n++;
    if (r.vol > cur.max.vol) cur.max = r;
    prev = r;
  }
  for (const w of windows) {
    console.log(`窗口 帧 ${w.from.f}~${w.to.f}（${w.n} 帧）  流程${w.from.stage}/段${w.from.seg} → 流程${w.to.stage}/段${w.to.seg}`);
    console.log(`   最重: 流程${w.max.stage}/段${w.max.seg} 帧${w.max.f} 件=${w.max.name} 重叠(mm)=${JSON.stringify(w.max.ov)} 体积=${w.max.vol}`);
  }
  fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round142/aabb_windows.json'), JSON.stringify(res.rows, null, 0));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
