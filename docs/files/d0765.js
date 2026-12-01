// 在校正图上量出各元件的位置（面板边、印刷边框、屏幕、四颗按钮）
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9262, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  await pg.goto('http://127.0.0.1:9262/_hmi/blank.html', { waitUntil: 'load' });
  const out = await pg.evaluate(async () => {
    const img = new Image(); img.src = '/_hmi/rectified.png?v=' + Date.now(); await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0);
    const D = ctx.getImageData(0, 0, W, H).data;
    const lum = (x, y) => { const o = (y * W + x) * 4; return 0.299 * D[o] + 0.587 * D[o + 1] + 0.114 * D[o + 2]; };
    const rgb = (x, y) => { const o = (y * W + x) * 4; return [D[o], D[o + 1], D[o + 2]]; };
    const L = []; const f = n => Math.round(n * 10) / 10;

    // ---- 面板外框：亮(外壳) → 暗(黑边框) 的跳变
    function scanDark(start, end, step, fixed, horiz, th = 110) {
      let first = null, last = null;
      for (let t = start; t !== end; t += step) {
        const v = horiz ? lum(t, fixed) : lum(fixed, t);
        if (v < th) { if (first === null) first = t; last = t; }
        else if (first !== null && last !== null && Math.abs(t - last) > 4) { /* 连续断 */ }
      }
      return [first, last];
    }
    // 水平扫中间行（y=700 过屏幕）
    let y = 700, l = null, r = null;
    for (let x = 60; x < 1860; x++) { if (lum(x, y) < 110) { l = x; break; } }
    for (let x = 1859; x > 60; x--) { if (lum(x, y) < 110) { r = x; break; } }
    // 垂直扫中列（x=900）
    let x0 = 900, t0 = null, b0 = null;
    for (let yy = 40; yy < H; yy++) { if (lum(x0, yy) < 110) { t0 = yy; break; } }
    for (let yy = H - 1; yy > 40; yy--) { if (lum(x0, yy) < 110) { b0 = yy; break; } }
    L.push(`面板外框  L=${l}  R=${r}  T=${t0}  B=${b0}   W=${r - l}  H=${b0 - t0}  aspect=${f((r - l) / (b0 - t0))}`);

    // ---- 印刷边框（暗区里的一条亮线）
    function brightIn(start, end, fixed, horiz, th = 120) {
      const res = [];
      let run = [];
      for (let t = start; t <= end; t++) {
        const v = horiz ? lum(t, fixed) : lum(fixed, t);
        if (v > th) run.push(t); else run.push(null);
      }
      // 找连续亮段（>=2px）
      let i = 0; while (i < run.length) {
        if (run[i] !== null) { let j = i; while (j < run.length && run[j] !== null) j++; if (j - i >= 2) res.push([run[i], run[j - 1]]); i = j; }
        else i++;
      }
      return res;
    }
    const yMid = 700;
    L.push(`行 y=${yMid} 暗区内的亮线: ${JSON.stringify(brightIn(l + 8, r - 8, yMid, true))}`);
    const xMid = 900;
    L.push(`列 x=${xMid} 暗区内的亮线: ${JSON.stringify(brightIn(t0 + 8, b0 - 8, xMid, false))}`);

    // 顶部印刷线（在屏幕上方、MCGS 右侧的列 x=1100 上量）
    L.push(`列 x=1100 亮线: ${JSON.stringify(brightIn(t0 + 8, b0 - 8, 1100, false))}`);
    L.push(`列 x=600  亮线: ${JSON.stringify(brightIn(t0 + 8, b0 - 8, 600, false))}`);

    // ---- 屏幕（最暗区域，已由四角给出近似范围）复核：扫 x=700 列找 <45 的段
    const darkSeg = (xx) => {
      const res = []; let s = null;
      for (let yy = t0; yy < b0; yy++) { const v = lum(xx, yy); if (v < 48) { if (s === null) s = yy; } else { if (s !== null && yy - s > 6) res.push([s, yy - 1]); s = null; } }
      if (s !== null) res.push([s, b0]);
      return res;
    };
    L.push(`屏幕 列x=700 <48 段: ${JSON.stringify(darkSeg(700))}`);
    L.push(`屏幕 列x=1200 <48 段: ${JSON.stringify(darkSeg(1200))}`);

    // ---- 右侧按钮：按颜色聚类
    const classes = {
      red: (r, g, bl) => r > 80 && r > g * 1.9 && r > bl * 1.9,
      green: (r, g, bl) => g > 55 && g > r * 1.5 && g > bl * 1.5,
      yellow: (r, g, bl) => r > 130 && g > 105 && bl < 80 && Math.abs(r - g) < 60,
    };
    for (const [nm, fn] of Object.entries(classes)) {
      const pts = [];
      for (let yy = 0; yy < H; yy += 2) for (let xx = 1440; xx < W; xx += 2) {
        const [r, g, bl] = rgb(xx, yy); if (fn(r, g, bl)) pts.push(xx, yy);
      }
      if (!pts.length) { L.push(`${nm}: 无`); continue; }
      // 按 y 聚成几簇
      const ys = []; for (let i = 1; i < pts.length; i += 2) ys.push(pts[i]);
      ys.sort((a, b2) => a - b2);
      const clusters = []; let cur = [ys[0], ys[0]];
      for (const v of ys) { if (v - cur[1] > 25) { clusters.push(cur); cur = [v, v]; } else cur[1] = v; }
      clusters.push(cur);
      L.push(`${nm}: ${clusters.length} 簇 ${JSON.stringify(clusters)}  (像素数 ${pts.length / 2})`);
      // 每簇的 x 范围
      for (const c of clusters) {
        let mnx = 1e9, mxx = -1e9;
        for (let i = 0; i < pts.length; i += 2) { const yy = pts[i + 1]; if (yy >= c[0] && yy <= c[1]) { mnx = Math.min(mnx, pts[i]); mxx = Math.max(mxx, pts[i]); } }
        L.push(`   簇 y[${c[0]},${c[1]}]  x[${mnx},${mxx}]  宽=${mxx - mnx} 高=${c[1] - c[0]}`);
      }
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
