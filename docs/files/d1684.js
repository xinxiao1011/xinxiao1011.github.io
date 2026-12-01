/**
 * 第 136 轮：三格对照图（俯视·带标注 / 角部特写 / 斜视），一张图讲清盒子落在哪。
 * 注意：setContent 没有 base URL，必须加 <base href="http://127.0.0.1:PORT/">，否则图片 404 全白。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9587;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

// 源图 1400×900 CSS（dsf2），画布位于 left 252 / top 52 / 846×720
const SCALE = 690 / 846;
const IMG_W = 1400 * SCALE;

const panels = [
  ['/tools/qa/_scratch/round136/a_top.png', '① 俯视（红框＝盒子足迹 109.8×110.0；青线＝右定位块内侧 x 0.4609；黄线＝后定位块内侧 z 0.3735）'],
  ['/tools/qa/_scratch/round136/n_corner2.png', '② 右后角特写：盒子两面贴住两块 2.0577 高的定位块，缝 1.00 mm / 0.51 mm'],
  ['/tools/qa/_scratch/round136/n_iso.png', '③ 斜视：盒底 2.0100 与台面齐平落座，无悬空、无陷坑，偏航 0°'],
];

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const html = `<!doctype html><html><head><base href="http://127.0.0.1:${PORT}/">
<style>
 *{margin:0;padding:0;box-sizing:border-box}
 body{background:#0a1420;font-family:"Microsoft YaHei","PingFang SC",sans-serif;padding:26px 26px 22px}
 h1{color:#e8f2ff;font-size:25px;font-weight:600;letter-spacing:.5px}
 h1 b{color:#38bdf8}
 .sub{color:#7c93ad;font-size:14px;margin:8px 0 20px;line-height:1.65}
 .row{display:flex;gap:16px}
 .cell{width:690px}
 .crop{width:690px;height:588px;overflow:hidden;position:relative;border-radius:10px;
       border:1px solid #22344a;background:#0d1a28}
 .crop img{position:absolute;width:${IMG_W}px;left:${-252 * SCALE}px;top:${-52 * SCALE}px}
 .cap{color:#9fb4c9;font-size:13px;line-height:1.55;margin-top:11px;height:44px}
 .foot{margin-top:18px;color:#6d8299;font-size:13px;border-top:1px solid #1c2c3f;padding-top:14px;line-height:1.7}
 .k{color:#e2e8f0;font-weight:600}
</style></head><body>
 <h1>流程一 · 盒子落点改为「固定台<b>右后两个定位块</b>」的角上</h1>
 <div class="sub">落点 (x 0.40500, z 0.31800)（世界米）｜盒底 2.0100 = 台面｜15 个关键帧按新盒心重解，残差 ≤ 0.02 mm</div>
 <div class="row">
  ${panels.map(([src, cap]) => `<div class="cell"><div class="crop"><img src="${src}"></div><div class="cap">${cap}</div></div>`).join('')}
 </div>
 <div class="foot">
   <span class="k">实测：</span>盒心 (0.40500, 2.06850, 0.31800)｜足迹 x 0.35012~0.45988 / z 0.26301~0.37299｜世界偏航 0.000°<br>
   <span class="k">净空：</span>盒底矩形 1 mm 栅格 11881 格，高于 2.0100 的格子 <b style="color:#4ade80">0</b> 格｜爪底 2.08755 高于块顶 2.05770 共 29.9 mm
 </div>
</body></html>`;

  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 2180, height: 900, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 500));
  const h = await pg.evaluate(() => document.body.scrollHeight);
  await pg.setViewport({ width: 2180, height: h, deviceScaleFactor: 1.5 });
  await new Promise(r => setTimeout(r, 400));
  await pg.screenshot({ path: 'tools/qa/_scratch/round136/sheet136.png' });
  console.log('sheet136.png', 2180, h);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
