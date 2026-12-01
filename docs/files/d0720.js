// 默认视角高分辨率截图 + 指定屏幕坐标取样射线
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const OUT=process.argv[2]||'_checks/hires.png';
const SC=parseFloat(process.env.SC||'2');
(async()=>{await new Promise(r=>server.listen(9177,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1500,height:940,deviceScaleFactor:SC});
await pg.goto('http://127.0.0.1:9177/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const rect=await pg.evaluate(()=>{const v=window.__twin;v.setAutoRotate(false);const r=v.renderer.domElement.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height,cw:v.camera.position.toArray().map(n=>+n.toFixed(3)),tg:v.controls.target.toArray().map(n=>+n.toFixed(3))};});
console.log(JSON.stringify(rect));
await pg.screenshot({path:OUT,clip:{x:rect.x,y:rect.y,width:rect.w,height:rect.h}});
await b.close();server.close();})();
