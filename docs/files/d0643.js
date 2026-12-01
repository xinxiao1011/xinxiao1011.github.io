const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9291,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9291/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1100);
 const st=await pg.evaluate(()=>{
   const v=window.__twin,fa=v.flowAction;
   fa.trigger(); let g=0; while(fa.active&&g<40000){fa.update(0.02);g++;}
   // 放宽轨道控制限位，避免相机被拉回
   if(v.controls){ v.controls.minDistance=0.01; v.controls.maxDistance=200;
     if('maxPolarAngle' in v.controls) v.controls.maxPolarAngle=Math.PI;
     if('minPolarAngle' in v.controls) v.controls.minPolarAngle=0; }
   const f=n=>(+n).toFixed(4);
   return {lid:fa.lid.position.toArray().map(f), chip:fa.chip.position.toArray().map(f),
     el:fa.state().elapsed};
 });
 console.log('落位: '+JSON.stringify(st));

 const shots=[
   ['_f71_seats.png', [0.90,3.20,0.55], [0.45,2.02,-0.05], 30],   // 盒子+三格同框
   ['_f71_cells.png', [0.45,2.92,-0.02], [0.414,2.012,-0.115], 22], // 三格俯视近景
   ['_f71_wide.png',  [1.75,3.55,1.45], [0.40,1.95,0.05], 32],    // 工位全景
 ];
 for(const [name,pos,tgt,fov] of shots){
   await pg.evaluate((p,t,fv)=>{const v=window.__twin,cam=v.camera;
     cam.fov=fv;cam.updateProjectionMatrix();cam.position.set(p[0],p[1],p[2]);
     v.controls.target.set(t[0],t[1],t[2]);v.controls.update();cam.lookAt(t[0],t[1],t[2]);},pos,tgt,fov);
   await wait(420);
   await pg.screenshot({path:ROOT+'/'+name});
 }
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
