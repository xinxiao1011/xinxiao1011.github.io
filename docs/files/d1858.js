const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9287,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9287/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1000);
 await pg.evaluate(()=>{const v=window.__twin,fa=v.flowAction;
   fa.trigger(); let g=0; while(fa.active&&g<40000){fa.update(0.02);g++;}
   const c=v.controls; if(c){c.minDistance=0.01;c.maxDistance=200;c.enableDamping=false;}});
 const shots=[
   ['_s_low.png',[0.47,2.13,-0.62],[0.47,2.012,-0.115],26],
   ['_s_low2.png',[0.47,2.17,-0.70],[0.47,2.012,-0.115],24],
   ['_s_45.png',[0.90,2.20,-0.48],[0.47,2.014,-0.115],26],
 ];
 for(const [n,p,t,fv] of shots){
   await pg.evaluate((p,t,fv)=>{const v=window.__twin,cam=v.camera;
     cam.fov=fv;cam.updateProjectionMatrix();cam.position.set(p[0],p[1],p[2]);
     v.controls.target.set(t[0],t[1],t[2]);v.controls.update();cam.lookAt(t[0],t[1],t[2]);
     cam.updateMatrixWorld(true);},p,t,fv);
   await wait(420); await pg.screenshot({path:ROOT+'/'+n});
 }
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
