// 实体 HMI 照片：最小面积矩形定屏幕四角 → 反算单应 → 整幅透视校正 → 输出正视图
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9261, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  await pg.goto('http://127.0.0.1:9261/_hmi/blank.html', { waitUntil: 'load' });
  const res = await pg.evaluate(async () => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.src = '/_hmi/src.jpg?v=' + Date.now();
    await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, W, H).data;

    // --- 暗色掩码（屏幕玻璃）+ 限区
    const m = new Uint8Array(W * H);
    for (let i = 0, j = 0; i < W * H; i++, j += 4) {
      if (d[j] < 78 && d[j + 1] < 78 && d[j + 2] < 78) m[i] = 1;
    }
    for (let y = 0; y < H; y++) for (let x = 1420; x < W; x++) m[y * W + x] = 0;
    const lab = new Int32Array(W * H); let cur = 0, bestPts = [];
    const st = new Int32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (!m[i] || lab[i]) continue;
      cur++; let sp = 0; st[sp++] = i; lab[i] = cur; const pts = [];
      while (sp) {
        const p = st[--sp]; const x = p % W, y = (p - x) / W;
        pts.push(x, y);
        if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = cur; st[sp++] = p - 1; }
        if (x < W - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = cur; st[sp++] = p + 1; }
        if (y > 0 && m[p - W] && !lab[p - W]) { lab[p - W] = cur; st[sp++] = p - W; }
        if (y < H - 1 && m[p + W] && !lab[p + W]) { lab[p + W] = cur; st[sp++] = p + W; }
      }
      if (pts.length > bestPts.length) bestPts = pts;
    }
    // --- 最小面积外接矩形
    let best = null;
    for (let deg = -15; deg <= 15; deg += 0.1) {
      const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
      let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
      for (let k = 0; k < bestPts.length; k += 2) {
        const x = bestPts[k], y = bestPts[k + 1];
        const u = x * c + y * s, v = -x * s + y * c;
        if (u < mnx) mnx = u; if (u > mxx) mxx = u; if (v < mny) mny = v; if (v > mxy) mxy = v;
      }
      const area = (mxx - mnx) * (mxy - mny);
      if (!best || area < best.area) best = { area, deg, c, s, mnx, mxx, mny, mxy };
    }
    const { c, s, mnx, mxx, mny, mxy } = best;
    const toXY = (u, v) => [u * c - v * s, u * s + v * c];
    const corners = [toXY(mnx, mny), toXY(mxx, mny), toXY(mxx, mxy), toXY(mnx, mxy)];
    const sw = mxx - mnx, sh = mxy - mny;

    // --- 单应 dest→src
    const OX = 430, OY = 380, DW = 1860, DH = 1440;
    const dst = [[OX, OY], [OX + sw, OY], [OX + sw, OY + sh], [OX, OY + sh]];
    const A = [], Bv = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = dst[i], [u, v] = corners[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); Bv.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); Bv.push(v);
    }
    const n = 8, M = A.map((r, i) => [...r, Bv[i]]);
    for (let col = 0; col < n; col++) {
      let piv = col; for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      [M[col], M[piv]] = [M[piv], M[col]];
      const dv = M[col][col];
      for (let k = col; k <= n; k++) M[col][k] /= dv;
      for (let r = 0; r < n; r++) {
        if (r === col) continue; const f = M[r][col]; if (!f) continue;
        for (let k = col; k <= n; k++) M[r][k] -= f * M[col][k];
      }
    }
    const hp = M.map(r => r[n]);

    // --- 反向映射 + 双线性
    const out = ctx.createImageData(DW, DH), od = out.data;
    for (let y = 0; y < DH; y++) {
      for (let x = 0; x < DW; x++) {
        const den = hp[6] * x + hp[7] * y + 1;
        const u = (hp[0] * x + hp[1] * y + hp[2]) / den;
        const v = (hp[3] * x + hp[4] * y + hp[5]) / den;
        const o = (y * DW + x) * 4;
        if (u < 0 || v < 0 || u >= W - 1 || v >= H - 1) { od[o] = 25; od[o + 1] = 25; od[o + 2] = 25; od[o + 3] = 255; continue; }
        const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
        for (let ch = 0; ch < 3; ch++) {
          const p00 = (y0 * W + x0) * 4 + ch, p10 = p00 + 4, p01 = p00 + W * 4, p11 = p01 + 4;
          od[o + ch] = (d[p00] * (1 - fx) * (1 - fy) + d[p10] * fx * (1 - fy) + d[p01] * (1 - fx) * fy + d[p11] * fx * fy) | 0;
        }
        od[o + 3] = 255;
      }
    }
    const cv2 = document.createElement('canvas'); cv2.width = DW; cv2.height = DH;
    cv2.getContext('2d').putImageData(out, 0, 0);
    return {
      rotDeg: +best.deg.toFixed(2), screenPx: [+sw.toFixed(1), +sh.toFixed(1)],
      aspect: +(sw / sh).toFixed(4), corners: corners.map(p => p.map(v2 => +v2.toFixed(1))),
      layout: { OX, OY, DW, DH }, png: cv2.toDataURL('image/png')
    };
  });
  fs.writeFileSync(path.join(ROOT, '_hmi', 'rectified.png'), Buffer.from(res.png.split(',')[1], 'base64'));
  delete res.png;
  console.log(JSON.stringify(res));
  await b.close(); server.close();
})();
