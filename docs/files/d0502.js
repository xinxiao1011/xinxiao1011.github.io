/**
 * 第 133 轮出对照图：左「用户截图基准」/ 右「修改后同机位」，右侧叠一条水平基准线。
 * 用无头浏览器排版（本机没有图像合成库，这条路最省事）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round133');
const PORT = 9536;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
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

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  body{margin:0;background:#0a1020;font-family:"Microsoft YaHei",system-ui;color:#dfe9f5}
  .wrap{display:flex;gap:22px;padding:22px}
  .col{flex:0 0 auto}
  .cap{font-size:20px;font-weight:700;margin:0 0 10px 2px;color:#9fd7ff}
  .cap span{font-weight:400;color:#8aa0b8;font-size:16px}
  .frame{position:relative;border:1px solid #24405f;border-radius:6px;overflow:hidden;background:#0d1526}
  .frame img{display:block}
  .rv{position:absolute;left:0;right:0;height:0;border-top:2px dashed #00dcff}
  .rv b{position:absolute;left:8px;top:4px;font-size:15px;color:#00dcff;font-weight:700}
  .vline{position:absolute;top:0;bottom:0;width:0;border-left:2px dashed rgba(255,90,90,.85)}
</style></head><body><div class="wrap">
  <div class="col">
    <div class="cap">你的截图（基准）<span>　小臂上翘约 5°，不是直角</span></div>
    <div class="frame" style="width:580px;height:558px"><img src="/tools/qa/_scratch/round133/user_shot.png" width="580" height="558"></div>
  </div>
  <div class="col">
    <div class="cap">修改后同机位<span>　小臂屏幕倾角 0.00°，与大臂严格 90°</span></div>
    <div class="frame" style="width:960px;height:600px">
      <img src="/tools/qa/_scratch/round133/std_arm.png" width="960" height="600">
      <div class="rv" style="top:169px"><b>水平基准线 · 小臂轴线</b></div>
    </div>
  </div>
</div></body></html>`;

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1620, height: 690, deviceScaleFactor: 1.5 });
  await pg.goto(`http://127.0.0.1:${PORT}/tools/qa/_scratch/round133/compare.html`, { waitUntil: 'domcontentloaded' });
  await pg.setContent(html, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 500));
  await pg.screenshot({ path: path.join(OUT, 'compare133.png') });
  await b.close(); srv.close();
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
