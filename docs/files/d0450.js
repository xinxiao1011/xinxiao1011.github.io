const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9579;
const MIME = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const srv = http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
(async()=>{
 await new Promise(r=>srv.listen(PORT,r));
 const b = await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist']});
 const pg = await b.newPage(); await pg.setViewport({width:1200,height:800,deviceScaleFactor:1});
 await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,2500));
 const o = await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE;
   const before=[v.camera.position.x,v.camera.position.y,v.camera.position.z];
   v.camera.position.set(0.405,2.30,0.3184);
   v.camera.up.set(0,0,-1);
   v.controls.target.set(0.405,2.00,0.318);
   v.camera.lookAt(new T.Vector3(0.405,2.00,0.318));
   v.controls.update();
   const after=[v.camera.position.x,v.camera.position.y,v.camera.position.z];
   return {before, after, minD:v.controls.minDistance, maxD:v.controls.maxDistance,
     fov:v.camera.fov, near:v.camera.near, far:v.camera.far,
     tgt:[v.controls.target.x,v.controls.target.y,v.controls.target.z]};
 });
 console.log(JSON.stringify(o,null,1));
 await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
