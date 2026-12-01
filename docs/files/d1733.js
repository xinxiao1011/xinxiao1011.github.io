/** 第 136 轮：右后角「中景」——比 n_corner 退远一点，能同时看清盒子、两块定位块、台面 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9589;
const MIME = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const srv = http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
const OUT='tools/qa/_scratch/round136';
(async()=>{
 await new Promise(r=>srv.listen(PORT,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900,deviceScaleFactor:2});
 await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,3000));
 await pg.evaluate(()=>{
   const v=window.__twin, fa=v.flowAction;
   fa.trigger(); let n=0;
   while(n<9000 && !(fa.stage===0 && fa.seg>=15)){ fa.update(1/60); n++; }
   const cv=document.querySelector('canvas');
   document.querySelectorAll('body *').forEach(e=>{ if(e===cv||e.contains(cv))return; e.style.visibility='hidden'; });
   v.toggleLabels&&v.toggleLabels(false);
   v.controls.minDistance=0.03; v.controls.maxDistance=60;
 });
 await new Promise(r=>setTimeout(r,400));
 const p=[0.4050+0.245,2.245,0.3180+0.265], t=[0.4380,2.045,0.3400];
 await pg.evaluate((p,t)=>{
   const v=window.__twin,T=window.__THREE;
   v.camera.up.set(0,1,0);
   v.camera.position.set(p[0],p[1],p[2]);
   v.controls.target.set(t[0],t[1],t[2]);
   v.camera.lookAt(new T.Vector3(t[0],t[1],t[2]));
   v.controls.update(); v.camera.updateMatrixWorld(true);
 },p,t);
 await new Promise(r=>setTimeout(r,450));
 await pg.screenshot({path:path.join(OUT,'n_corner2.png')});
 console.log('saved n_corner2.png');
 await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
