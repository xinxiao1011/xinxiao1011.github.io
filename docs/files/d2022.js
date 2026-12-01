/**
 * 第 140 轮验收：白色 L 形包夹指的「张开 → 收爪夹紧 → 提走 → 放件 → 张开」全过程
 * ——————————————————————————————————————————————————————————————
 * 逐帧记录（世界 mm）：
 *   gap   两片爪内侧面的间距（用爪片几何的真实内侧面，不是 AABB 投影）
 *   boxW  盒子在「开合方向」上的宽度（盒角点投到 group 局部 z）
 *   side  每侧间隙 = (gap − boxW)/2，负 = 压进盒壁
 * 并在段边界检查盒子是否跳变（held9 交接那一刻）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9676;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
});

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 800 });
  pg.on('pageerror', e => console.log('PAGEERROR', String(e)));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3200));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, arm = v.unloadArm;
    const K = arm.group.scale.x;
    const pb = arm.jawParts.map(p => p.m.geometry.boundingBox);
    const pzs = () => arm.jawParts.map(p => p.m.position.z);

    const gapMM = () => {
      const z = pzs();
      return ((pb[1].min.z + z[1]) - (pb[0].max.z + z[0])) * K * 1000;
    };
    /* 盒子在 group 局部 z 上的宽度：取盒子世界包围盒 8 角，变换到 group 局部 */
    const boxLocalW = () => {
      const bb = new T.Box3().setFromObject(fa.box);
      const inv = new T.Matrix4().copy(arm.group.matrixWorld).invert();
      let lo = Infinity, hi = -Infinity;
      const p = new T.Vector3();
      for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z);
        p.applyMatrix4(inv);
        lo = Math.min(lo, p.z); hi = Math.max(hi, p.z);
      }
      return (hi - lo) * K * 1000;
    };

    const rows = [];
    const jumps = [];
    let prevBox = null, prevKey = '';
    fa.trigger();
    for (let f = 0; f < 36000; f++) {
      fa.update(1 / 60);
      if (fa.stage !== 8) { if (fa.stage > 8) break; continue; }
      arm.group.updateMatrixWorld(true);
      const gap = gapMM(), bw = boxLocalW();
      const bp = fa.box.position.clone();
      const key = fa.seg;
      if (prevKey !== key && prevBox) {
        const d = bp.clone().sub(prevBox).length() * 1000;
        if (d > 1.0) jumps.push({ at: key, dmm: +d.toFixed(2), from: prevBox.toArray().map(x => +x.toFixed(4)), to: bp.toArray().map(x => +x.toFixed(4)) });
      }
      prevKey = key; prevBox = bp;
      rows.push({ f, seg: fa.seg, loc: +(fa.state().local || 0).toFixed(3), gap: +gap.toFixed(1), bw: +bw.toFixed(1), side: +((gap - bw) / 2).toFixed(2), y: +bp.y.toFixed(4) });
    }

    /* 每段汇总 */
    const sum = {};
    for (const r of rows) {
      const k = r.seg;
      if (!sum[k]) sum[k] = { seg: k, n: 0, gapMin: 1e9, gapMax: -1e9, sideMin: 1e9, sideMax: -1e9, jz: [] };
      const s = sum[k];
      s.n++; s.gapMin = Math.min(s.gapMin, r.gap); s.gapMax = Math.max(s.gapMax, r.gap);
      s.sideMin = Math.min(s.sideMin, r.side); s.sideMax = Math.max(s.sideMax, r.side);
    }
    /* 每段首/末样本（看首尾是否对齐、有没有跳变） */
    const edges = {};
    for (const r of rows) {
      if (!edges[r.seg]) edges[r.seg] = { first: r, last: r };
      edges[r.seg].last = r;
    }
    return { sum: Object.values(sum), edges, jumps, jawParts: arm.jawParts.map(p => p.m.name) };
  });

  console.log('段 | 帧数 | 开口 min~max (mm) | 每侧间隙 min~max (mm) | 段首开口/段末开口');
  for (const s of out.sum) {
    const e = out.edges[s.seg];
    console.log(`${String(s.seg).padStart(2)} | ${String(s.n).padStart(4)} | ${s.gapMin.toFixed(1).padStart(6)} ~ ${s.gapMax.toFixed(1).padStart(6)} | ${s.sideMin.toFixed(2).padStart(6)} ~ ${s.sideMax.toFixed(2).padStart(6)} | ${e.first.gap.toFixed(1).padStart(6)} / ${e.last.gap.toFixed(1).padStart(6)}`);
  }
  console.log('\n段边界盒子跳变 >1mm：', out.jumps.length ? JSON.stringify(out.jumps) : '无');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
