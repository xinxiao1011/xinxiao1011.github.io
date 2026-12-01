// 三连拍：给三组机位，输出裁剪图
// node shot3.js "cx,cy,cz,tx,ty,tz;..." TAG
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const SETS=(process.argv[2]||'').split(';').filter(Boolean).map(s=>s.split(',').map(Number));
const TAG=process.argv[3]||'s3';
(async()=>{
await new Promise(r=>server.listen(9106,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9106/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{window.__twin.setAutoRotate(false);window.__twin.toggleLabels(false);});
await new Promise(r=>setTimeout(r,700));
const rc=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top)];});
let i=0;
for(const s of SETS){
  await pg.evaluate((a)=>{const v=window.__twin;v.camera.position.set(a[0],a[1],a[2]);v.controls.target.set(a[3],a[4],a[5]);v.controls.update();v.camera.updateMatrixWorld(true);},s);
  await new Promise(r=>setTimeout(r,450));
  await pg.screenshot({path:`_checks/${TAG}_${i}.png`,clip:{x:rc[0],y:rc[1],width:600,height:520}});
  console.log('ok',i);
  i++;
}
await b.close();server.close();
})();
