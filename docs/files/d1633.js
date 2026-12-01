const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9476;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:900000,userDataDir:path.join(os.tmpdir(),'wb115t_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:900,height:700});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,600));
 const o=await pg.evaluate(()=>{
   const v=window.__twin, TH=window.__THREE, S=2.386016545956327e-3;
   const out={};
   const src=v.gripScene;
   if(!src){ out.err='no gripScene'; return out; }
   src.updateMatrixWorld(true);
   const bb0=new TH.Box3().setFromObject(src);
   out.glbBB={min:bb0.min.toArray().map(x=>+x.toFixed(4)),max:bb0.max.toArray().map(x=>+x.toFixed(4)),
     sizeMM:[+((bb0.max.x-bb0.min.x)/S).toFixed(1),+((bb0.max.y-bb0.min.y)/S).toFixed(1),+((bb0.max.z-bb0.min.z)/S).toFixed(1)]};
   out.nodes=[];
   src.traverse(o=>{ if(!o.isMesh) return;
     const bb=new TH.Box3().setFromObject(o);
     out.nodes.push({n:o.name,cn:o.userData.cn,
       relMM:{ x:[+((bb.min.x-bb0.min.x)/S).toFixed(1),+((bb.max.x-bb0.min.x)/S).toFixed(1)],
               y:[+((bb.min.y-bb0.min.y)/S).toFixed(1),+((bb.max.y-bb0.min.y)/S).toFixed(1)],
               z:[+((bb.min.z-bb0.min.z)/S).toFixed(1),+((bb.max.z-bb0.min.z)/S).toFixed(1)] },
       tri:o.geometry.index?o.geometry.index.count/3:o.geometry.attributes.position.count/3});
   });
   // 盒子
   const fa=v.flowAction;
   if(fa&&fa.box){ const bb=new TH.Box3().setFromObject(fa.box);
     out.box={sizeMM:[+((bb.max.x-bb.min.x)/S).toFixed(1),+((bb.max.y-bb.min.y)/S).toFixed(1),+((bb.max.z-bb.min.z)/S).toFixed(1)]}; }
   out.jawWorld=fa?fa.jawWorld:null;
   out.jawGap0mm=fa?+(fa.jawGap0/S).toFixed(2):null;
   out.jaws=fa?(fa.jaws||[]).map(j=>({s:j.s,n:j.jaw.name,pos:j.jaw.position.toArray().map(x=>+x.toFixed(4))})):null;
   out.jawAxis=fa?fa.jawAxis:null;
   return out;
 });
 console.log(JSON.stringify(o,null,1));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
