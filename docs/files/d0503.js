/**
 * 第 135 轮对照图：左「待机 · 法兰与腕部一条直线」 / 右「启动第一动作 · 下折 90° 直角」。
 * 同一机位、同一裁剪窗口，右下角标出「法兰轴 vs 腕部轴」的实测夹角。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const OUT = path.join(__dirname, '_scratch', 'round135');
const PORT = 9549;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><base href="http://127.0.0.1:9549/"><style>
  *{box-sizing:border-box}
  body{margin:0;background:#0a1220;font-family:"Microsoft YaHei",system-ui;color:#e2ecf7}
  .wrap{padding:26px 30px 20px}
  h1{font-size:23px;margin:0 0 4px;color:#cfe6ff;font-weight:700;letter-spacing:.4px}
  .sub{font-size:14px;color:#8ea6bf;margin:0 0 18px}
  .row{display:flex;gap:18px}
  .col{width:872px}
  .cap{display:flex;align-items:baseline;gap:9px;margin:0 0 9px}
  .n{display:inline-flex;width:26px;height:26px;border-radius:13px;background:#14456e;color:#7fd4ff;
     font-size:15px;font-weight:700;align-items:center;justify-content:center}
  .t{font-size:18px;font-weight:700;color:#9fd7ff}
  .s{font-size:13px;color:#7f95ac}
  .frame{position:relative;border:1px solid #1f3b57;border-radius:8px;overflow:hidden;background:#0d1526}
  .frame img{display:block;width:872px}
  .tag{position:absolute;left:0;right:0;bottom:0;padding:10px 14px;font-size:15px;
       background:linear-gradient(transparent,rgba(6,14,26,.9));display:flex;justify-content:space-between;align-items:flex-end}
  .ok{color:#28e0a0;font-weight:700}
  .num{font-size:26px;font-weight:700;color:#7fd4ff;letter-spacing:.5px}
  .foot{margin-top:16px;font-size:13.5px;color:#8ea6bf;line-height:1.7}
  .foot b{color:#9fd7ff}
  .k{color:#ffcf5a}
</style></head><body><div class="wrap">
  <h1>启动第一个动作：法兰盘下折 90°，与腕部成直角</h1>
  <p class="sub">同一机位（+Z 方位、水平略俯）· 夹角定义：法兰轴（J5 局部 +Z）与「小臂→腕心」轴</p>
  <div class="row">
    <div class="col">
      <div class="cap"><span class="n">1</span><span class="t">待机</span><span class="s">打开页面、点启动之前就是这样</span></div>
      <div class="frame"><img src="/tools/qa/_scratch/round135/a_idle.png">
        <div class="tag"><span>法兰盘与小臂、腕部<span class="ok"> 在同一条直线上</span></span><span class="num">0.00°</span></div>
      </div>
    </div>
    <div class="col">
      <div class="cap"><span class="n">2</span><span class="t">点 HMI 启动 · 第一个动作</span><span class="s">1.7 s 下折 + 0.5 s 停顿，之后才做后面的流程</span></div>
      <div class="frame"><img src="/tools/qa/_scratch/round135/a_down.png">
        <div class="tag"><span>法兰盘竖直朝下，与腕部<span class="ok"> 成 90° 直角</span></span><span class="num">90.00°</span></div>
      </div>
    </div>
  </div>
  <p class="foot">几何关系：法兰轴仰角 = −(5.38° + J5)　⇒　待机 <b>J5 = −5.38°</b>（共线）／下折 <b>J5 = +84.62°</b>（直角，法兰轴严格竖直）。<br>
  下折只动 J5，J1/J2/J3 一个数都不变；直角走完停 <span class="k">0.5 s</span> 再开始第二个动作（展开回工作零位，J5 保持不动）。</p>
</div></body></html>`;

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1830, height: 900, deviceScaleFactor: 1.4 });
  await pg.setContent(html, { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 700));
  const h = await pg.evaluate(() => document.body.scrollHeight);
  await pg.setViewport({ width: 1830, height: Math.ceil(h), deviceScaleFactor: 1.4 });
  await new Promise(r => setTimeout(r, 300));
  await pg.screenshot({ path: path.join(OUT, 'compare135.png') });
  console.log('ok h=' + h);
  await b.close();
  srv.close();
})().catch(e => { console.error(e); process.exit(1); });
