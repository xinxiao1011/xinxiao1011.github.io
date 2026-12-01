const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9479;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:900000,userDataDir:path.join(os.tmpdir(),'wb115d_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:900,height:700});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 pg.on('console',m=>{const t=m.text(); if(/夹爪|爪指|error|Error|失败/.test(t)) console.log('[c]',t);});
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,700));
 const o=await pg.evaluate(()=>{
   const v=window.__twin, TH=window.__THREE, S=2.386016545956327e-3;
   const j=v.gripJaw;
   const bb=e=>{const b=new TH.Box3().setFromObject(e); return {
     x:[+((b.min.x+0.20527)/S).toFixed(1),+((b.max.x+0.20527)/S).toFixed(1)],
     y:[+((b.min.y-2.1202)/S).toFixed(1),+((b.max.y-2.1202)/S).toFixed(1)],
     z:[+((b.min.z-0.86750)/S).toFixed(1),+((b.max.z-0.86750)/S).toFixed(1)]};};
   return {
     hasJaw: !!j, gapTuckMM: j?+j.gapTuckMM.toFixed(2):null, gapNow: j?j.gapNow:null,
     dTuckMM: j?+(j.dTuck/S).toFixed(1):null,
     jawN: j?bb(j.n):null, jawP: j?bb(j.p):null, body: j?bb(v.gripSeated):null,
     parts: v.meshes?v.meshes.length:0,
     toolHeld: v.flowAction.toolHeld, toolGrip: v.flowAction.toolGrip,
   };
 });
 console.log(JSON.stringify(o,null,1));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
