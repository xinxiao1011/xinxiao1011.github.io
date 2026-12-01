// 实体 HMI 照片：黑色面板四角自动检测（供 PIL 做透视校正）
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const IMG = 'D:/WX/xwechat_files/wxid_wsz5zxwbmky012_be46/temp/RWTemp/2026-11/e2c8f88a9e0feef65fc551955865a6e6/35926f3a6705f2c6715a7d51fe1772e1.jpg';
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox'] });
  const pg = await b.newPage();
  const data = 'data:image/jpeg;base64,' + fs.readFileSync(IMG).toString('base64');
  const out = await pg.evaluate(async (src) => {
    const img = new Image(); img.src = src;
    await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, W, H).data;
    // 暗色掩码：三通道都 < 78
    const m = new Uint8Array(W * H);
    for (let i = 0, j = 0; i < W * H; i++, j += 4) {
      if (d[j] < 78 && d[j + 1] < 78 && d[j + 2] < 78) m[i] = 1;
    }
    // 只保留 x < 1420 区域（右侧按钮区/机箱阴影不算）
    for (let y = 0; y < H; y++) for (let x = 1420; x < W; x++) m[y * W + x] = 0;
    // 最大连通域（4 邻域，栈）
    const lab = new Int32Array(W * H).fill(0);
    let best = null, cur = 0;
    const st = new Int32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (!m[i] || lab[i]) continue;
      cur++; let sp = 0; st[sp++] = i; lab[i] = cur; let n = 0;
      let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9;
      const pts = [];
      while (sp) {
        const p = st[--sp]; n++;
        const x = p % W, y = (p - x) / W;
        if (n % 7 === 0) pts.push(x, y);
        if (x < mnx) mnx = x; if (x > mxx) mxx = x;
        if (y < mny) mny = y; if (y > mxy) mxy = y;
        if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = cur; st[sp++] = p - 1; }
        if (x < W - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = cur; st[sp++] = p + 1; }
        if (y > 0 && m[p - W] && !lab[p - W]) { lab[p - W] = cur; st[sp++] = p - W; }
        if (y < H - 1 && m[p + W] && !lab[p + W]) { lab[p + W] = cur; st[sp++] = p + W; }
      }
      if (!best || n > best.n) best = { n, mnx, mxx, mny, mxy, pts };
    }
    // 极值角点（凸四边形近似）
    let tl = null, tr = null, bl = null, br = null, s1 = 1e9, s2 = -1e9, s3 = 1e9, s4 = -1e9;
    for (let k = 0; k < best.pts.length; k += 2) {
      const x = best.pts[k], y = best.pts[k + 1];
      if (x + y < s1) { s1 = x + y; tl = [x, y]; }
      if (x - y > s2) { s2 = x - y; tr = [x, y]; }
      if (x - y < s3) { s3 = x - y; bl = [x, y]; }
      if (x + y > s4) { s4 = x + y; br = [x, y]; }
    }
    return { W, H, n: best.n, bbox: [best.mnx, best.mny, best.mxx, best.mxy], tl, tr, bl, br };
  }, data);
  console.log(JSON.stringify(out));
  await b.close();
})();
