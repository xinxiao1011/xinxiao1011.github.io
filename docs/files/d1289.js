/**
 * 第 140 轮：量「白色 L 形包夹指」在流程九各时刻的真实开口 / 爪内侧面 / 盒面
 * ————————————————————————————————————————————————————————————————
 * 输出（世界米）：
 *   jaw   两片爪在「开合轴」上的投影范围（内侧面 = 靠中心那一端）
 *   box   盒子在开合轴上的投影范围
 *   gapPadToBox  每片爪内侧面到盒面的间距（正 = 有缝、负 = 压进去）
 * 另外打每个爪片的 y 范围，确认爪片竖向覆盖到盒身（不是只夹住盒盖）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PORT = 9671;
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
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 3200));

  const out = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction, T = window.__THREE;
    const arm = v.unloadArm;
    const box = fa.box;

    /* 开合轴 = 下料机械手 group 的局部 +z 在世界里的方向 */
    const axisOf = () => {
      arm.group.updateMatrixWorld(true);
      const q = new T.Quaternion();
      arm.group.getWorldQuaternion(q);
      const a = new T.Vector3(0, 0, 1).applyQuaternion(q);
      a.y = 0; a.normalize();
      return a;
    };
    /* 把 bbox 的 8 个角投到轴上，返回 [min,max] */
    const proj = (bb, ax) => {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < 8; i++) {
        const p = new T.Vector3(
          i & 1 ? bb.max.x : bb.min.x,
          i & 2 ? bb.max.y : bb.min.y,
          i & 4 ? bb.max.z : bb.min.z);
        const t = p.dot(ax);
        lo = Math.min(lo, t); hi = Math.max(hi, t);
      }
      return [lo, hi];
    };

    const snap = (tag) => {
      const ax = axisOf();
      const rows = [];
      for (const jp of arm.jawParts) {
        const bb = new T.Box3().setFromObject(jp.m);
        const [lo, hi] = proj(bb, ax);
        rows.push({ name: jp.m.name, sign: jp.sign, lo: +lo.toFixed(5), hi: +hi.toFixed(5),
          yMin: +bb.min.y.toFixed(5), yMax: +bb.max.y.toFixed(5),
          // 爪片靠中心那一面（内侧面）
          inner: +(jp.sign > 0 ? lo : hi).toFixed(5),
          outer: +(jp.sign > 0 ? hi : lo).toFixed(5) });
      }
      const bbBox = new T.Box3().setFromObject(box);
      const [blo, bhi] = proj(bbBox, ax);
      const mid = (blo + bhi) / 2;
      return {
        tag,
        stage: fa.stage, seg: fa.seg, local: +(fa.state().local || 0).toFixed(3),
        axis: [+ax.x.toFixed(3), +ax.z.toFixed(3)],
        jaws: rows,
        box: { lo: +blo.toFixed(5), hi: +bhi.toFixed(5), mid: +mid.toFixed(5),
          yMin: +bbBox.min.y.toFixed(5), yMax: +bbBox.max.y.toFixed(5) },
        // 每片爪内侧面到盒对应侧面的间隙
        clr: rows.map(r => +(r.sign > 0 ? (r.inner - bhi) : (blo - r.inner)).toFixed(5)),
        open: +(rows.reduce((a, r) => a + r.outer, 0) / 1).toFixed(0),
      };
    };

    /* —— 一路推进，在流程九的关键帧停住量 —— */
    const want = { 2: [0.8], 3: [0.15, 0.9], 4: [0.4, 0.95], 5: [0.15, 0.6, 0.95], 6: [0.5], 7: [0.5], 8: [0.5], 9: [0.2, 0.6, 0.95], 10: [0.5], 11: [0.5] };
    const res = [];
    fa.trigger();
    let guard = 0;
    const marks = [];
    for (const s of Object.keys(want)) for (const l of want[s]) marks.push({ seg: +s, l });
    marks.sort((a, b) => a.seg - b.seg || a.l - b.l);
    let mi = 0;
    while (guard++ < 40000 && mi < marks.length) {
      fa.update(1 / 60);
      const st = fa.state();
      const m = marks[mi];
      if (fa.stage === 8 && (fa.seg > m.seg || (fa.seg === m.seg && st.local >= m.l))) {
        if (fa.seg === m.seg) res.push(snap(`s${m.seg}@${m.l}`));
        else res.push({ tag: `s${m.seg}@${m.l}`, skipped: true });
        mi++;
      }
      if (!fa.active) break;
    }
    return { res, jawParts: arm.jawParts.map(p => p.m.name) };
  });

  console.log(JSON.stringify(out, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
