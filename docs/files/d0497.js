/* 交付对照图：实物特写 ↔ 孪生正投影，并排同高 */
const puppeteer = require('puppeteer-core');
const fs = require('fs'); const path = require('path'); const http = require('http');
const ROOT = process.cwd();
const PHOTO = 'D:/WX/xwechat_files/wxid_wsz5zxwbmky012_be46/temp/RWTemp/2026-11/e2c8f88a9e0feef65fc551955865a6e6/276c59ffc8646fa3f90802849c63704c.jpg';
const TWIN  = path.join(ROOT,'tools/qa/_scratch/round143/lc_ortho_front.png');
const OUT   = path.join(ROOT,'tools/qa/_scratch/round143/cmp_front.png');
const b64 = p => 'data:image/'+(p.toLowerCase().endsWith('.jpg')?'jpeg':'png')+';base64,'+fs.readFileSync(p).toString('base64');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;background:#fff;font-family:"Segoe UI","Microsoft YaHei",sans-serif}
  .wrap{display:flex;gap:18px;padding:22px 26px 20px;align-items:flex-start}
  .col{flex:1;display:flex;flex-direction:column;align-items:center;gap:10px}
  .box{width:100%;height:760px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#f7f8fa;border:1px solid #e3e6ea;border-radius:8px}
  .box img{max-width:100%;max-height:100%;object-fit:contain}
  h3{margin:0;font-size:15px;color:#1f2430;font-weight:600}
  .sub{font-size:12px;color:#7a8291;margin-top:-4px}
  .bar{display:flex;gap:16px;justify-content:center;padding:0 0 10px;font-size:12px;color:#4a5262}
  .k{color:#111;font-weight:600}
</style></head><body>
<div class="bar">
  <span>件体 <span class="k">78 × 60 × 254 mm</span></span>
  <span>感光窗宽 <span class="k">28 mm</span>（占正面 <span class="k">0.35</span>）</span>
  <span>整件（含支架）<span class="k">288 mm</span></span>
  <span>安装面 <span class="k">贴合立柱内侧面，间隙 0 mm</span></span>
</div>
<div class="wrap">
  <div class="col"><h3>实物特写</h3><div class="sub">276c59ff…jpg</div><div class="box"><img src="${b64(PHOTO)}"></div></div>
  <div class="col"><h3>数字孪生 · 正投影</h3><div class="sub">lc_ortho_front.png（同一缩放口径）</div><div class="box"><img src="${b64(TWIN)}"></div></div>
</div></body></html>`;
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(html);});
(async()=>{
  await new Promise(r=>srv.listen(9784,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox']});
  const pg=await b.newPage();
  await pg.setViewport({width:1180,height:880,deviceScaleFactor:2});
  await pg.goto('http://127.0.0.1:9784/',{waitUntil:'load'});
  await new Promise(r=>setTimeout(r,500));
  await pg.screenshot({path:OUT,fullPage:true});
  console.log('saved', OUT);
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
