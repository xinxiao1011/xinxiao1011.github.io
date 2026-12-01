const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9477;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:900000,userDataDir:path.join(os.tmpdir(),'wb115b_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:900,height:700});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(600);
 const o=await pg.evaluate(()=>{
   const v=window.__twin, TH=window.__THREE, S=2.386016545956327e-3;
   const fa=v.flowAction;
   const r={};
   const bb=e=>{const b=new TH.Box3().setFromObject(e);return [((b.max.x-b.min.x)/S).toFixed(1),((b.max.y-b.min.y)/S).toFixed(1),((b.max.z-b.min.z)/S).toFixed(1)];};
   if(fa.box) r.box=bb(fa.box);
   if(fa.tool) r.tool=bb(fa.tool);
   r.gripParts=(fa.gripParts||[]).length;
   r.gripBatches=(fa.gripBatches||[]).length;
   r.toolHeld=fa.toolHeld; r.toolsRemoved=v.toolsRemoved; r.toolGrip=fa.toolGrip;
   r.boxName=fa.box&&fa.box.name;
   r.boxKids=fa.box?fa.box.children.length:0;
   // 盒子网格数
   let n=0; if(fa.box) fa.box.traverse(x=>{if(x.isMesh)n++;});
   r.boxMeshes=n;
   return r;
 });
 console.log(JSON.stringify(o,null,1));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
