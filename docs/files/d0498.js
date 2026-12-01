/* 交付对照图 2：实物全景 ↔ 孪生整机 */
const puppeteer = require('puppeteer-core');
const fs=require('fs'), path=require('path'), http=require('http');
const ROOT=process.cwd();
const PHOTO='D:/WX/xwechat_files/wxid_wsz5zxwbmky012_be46/temp/RWTemp/2026-11/e2c8f88a9e0feef65fc551955865a6e6/ab791bee5771d7eef723b2eaaec774f2.jpg';
const TWIN=path.join(ROOT,'tools/qa/_scratch/round143/p_full.png');
const OUT=path.join(ROOT,'tools/qa/_scratch/round143/cmp_full.png');
const b64=p=>'data:image/'+(p.toLowerCase().endsWith('.jpg')?'jpeg':'png')+';base64,'+fs.readFileSync(p).toString('base64');
const html=`<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:#fff;font-family:"Segoe UI","Microsoft YaHei",sans-serif}
.bar{display:flex;gap:18px;justify-content:center;padding:14px 0 8px;font-size:12px;color:#4a5262}
.k{color:#111;font-weight:600}
.wrap{display:flex;gap:16px;padding:0 20px 20px;align-items:flex-start}
.col{flex:1;display:flex;flex-direction:column;align-items:center;gap:8px}
h3{margin:0;font-size:15px;color:#1f2430}
.sub{font-size:12px;color:#7a8291}
.box{width:100%;height:520px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#f7f8fa;border:1px solid #e3e6ea;border-radius:8px}
.box img{max-width:100%;max-height:100%;object-fit:contain}
</style></head><body>
<div class="bar"><span>四根立柱 <span class="k">A/B/C/D</span> 各装 1 只</span><span>安装面 <span class="k">朝台面中心</span></span><span>感光窗 <span class="k">朝内对射</span></span><span>件顶 <span class="k">低于柱顶 139 mm</span></span></div>
<div class="wrap">
 <div class="col"><h3>实物全景</h3><div class="sub">ab791bee…jpg</div><div class="box"><img src="${b64(PHOTO)}"></div></div>
 <div class="col"><h3>数字孪生 · 整机</h3><div class="sub">p_full.png</div><div class="box"><img src="${b64(TWIN)}"></div></div>
</div></body></html>`;
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(html);});
(async()=>{ await new Promise(r=>srv.listen(9785,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1240,height:660,deviceScaleFactor:2});
 await pg.goto('http://127.0.0.1:9785/',{waitUntil:'load'}); await new Promise(r=>setTimeout(r,400));
 await pg.screenshot({path:OUT,fullPage:true}); console.log('saved',OUT); await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
