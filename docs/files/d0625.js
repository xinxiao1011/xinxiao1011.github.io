const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT=process.cwd(),OUT=path.join(__dirname,'_scratch','round131'),PORT=9559;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.hdr':'application/octet-stream'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';
 fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
(async()=>{
 await new Promise(r=>srv.listen(PORT,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist']});
 const pg=await b.newPage(); await pg.setViewport({width:420,height:700});
 await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await pg.addStyleTag({content:'#app{display:block}.stage{position:fixed;inset:0;width:100vw;height:100vh;border:0}'});
 await new Promise(r=>setTimeout(r,1000));
 await pg.evaluate(()=>{const v=window.__twin;v._autoFrame=false;v.toggleLabels(false);v.flowAction.autoAim=false;v.flowAction.snapIdleTo=()=>false;document.querySelectorAll('.hmi').forEach(n=>n.style.display='none');});
 for(const [el,R] of [[6,1.55],[12,1.7],[20,1.9],[26,2.0]]){
   await pg.evaluate(({el,R})=>{
     const T=window.__THREE,v=window.__twin,fa=v.flowAction;
     const base=fa.rigs.J1.getWorldPosition(new T.Vector3());
     const a=50.7*Math.PI/180,e=el*Math.PI/180;
     v.camera.position.set(base.x+R*Math.cos(e)*Math.cos(a), base.y+1.9+R*Math.sin(e), base.z+R*Math.cos(e)*Math.sin(a));
     const t=new T.Vector3(base.x,base.y+1.9,base.z);
     v.controls.target.copy(t); v.camera.lookAt(t); v.controls.update(); v.camera.updateMatrixWorld(true);
   },{el,R});
   await new Promise(r=>setTimeout(r,250));
   await pg.screenshot({path:path.join(OUT,`el${el}.png`)});
 }
 await b.close(); srv.close(); console.log('ok');
})();
