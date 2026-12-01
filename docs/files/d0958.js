const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9290,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9290/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1000);
 await pg.evaluate(()=>{
   const v=window.__twin,fa=v.flowAction;
   fa.trigger(); let g=0; while(fa.active&&g<40000){fa.update(0.02);g++;}
   const c=v.controls; if(c){c.minDistance=0.01;c.maxDistance=200;c.maxPolarAngle=Math.PI;c.minPolarAngle=0;c.enableDamping=false;}
 });
 // 四个候选机位
 const shots=[
   ['_c1.png',[0.92,2.235,0.40],[0.470,2.018,-0.120],22],
   ['_c2.png',[0.474,2.520,-0.010],[0.474,2.012,-0.122],15],
   ['_c3.png',[0.80,2.320,-0.52],[0.470,2.015,-0.120],22],
   ['_c4.png',[0.474,2.30,-0.60],[0.474,2.012,-0.122],18],
 ];
 for(const [n,p,t,fv] of shots){
   await pg.evaluate((p,t,fv)=>{const v=window.__twin,cam=v.camera;
     cam.fov=fv;cam.updateProjectionMatrix();cam.position.set(p[0],p[1],p[2]);
     v.controls.target.set(t[0],t[1],t[2]);v.controls.update();cam.lookAt(t[0],t[1],t[2]);
     cam.updateMatrixWorld(true);},p,t,fv);
   await wait(400);
   await pg.screenshot({path:ROOT+'/'+n});
 }
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
