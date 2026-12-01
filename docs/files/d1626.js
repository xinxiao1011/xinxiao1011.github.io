const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9471;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:600000,userDataDir:path.join(os.tmpdir(),'wb115_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:900,height:700});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,800));
 const o=await pg.evaluate(()=>{
   const v=window.__twin, TH=window.__THREE;
   const S=2.386016545956327e-3;
   const gs=v.gripSeated;
   const out={nodes:[],bb:null};
   if(!gs) return {err:'no gripSeated'};
   gs.updateMatrixWorld(true);
   const bb=new TH.Box3().setFromObject(gs);
   out.bb={min:bb.min.toArray().map(x=>+x.toFixed(4)),max:bb.max.toArray().map(x=>+x.toFixed(4))};
   out.bbMM={top:+((bb.max.y-2.1202)/S).toFixed(1),bot:+((bb.min.y-2.1202)/S).toFixed(1),
             widMM:+((bb.max.x-bb.min.x)/S).toFixed(1),depMM:+((bb.max.z-bb.min.z)/S).toFixed(1)};
   gs.traverse(o=>{ if(!o.isMesh) return;
     const b2=new TH.Box3().setFromObject(o);
     out.nodes.push({n:o.name,cn:o.userData.cn,
       y:[+((b2.min.y-2.1202)/S).toFixed(1),+((b2.max.y-2.1202)/S).toFixed(1)],
       x:[+((b2.min.x-bb.min.x)/S).toFixed(0),+((b2.max.x-bb.min.x)/S).toFixed(0)],
       z:[+((b2.min.z-bb.min.z)/S).toFixed(0),+((b2.max.z-bb.min.z)/S).toFixed(0)],
       tri:o.geometry.index?o.geometry.index.count/3:o.geometry.attributes.position.count/3});
   });
   const fa=v.flowAction;
   out.tool=fa&&fa.tool?{name:fa.tool.name,children:fa.tool.children.map(c=>c.name)}:null;
   out.jaws=fa?(fa.jaws||[]).map(j=>j.jaw.name):null;
   out.jawWorld=fa?fa.jawWorld:null;
   out.jawGap0=fa?fa.jawGap0:null;
   return out;
 });
 console.log(JSON.stringify(o,null,1));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
