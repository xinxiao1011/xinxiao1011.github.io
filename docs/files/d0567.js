const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9294,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1000,height:700});
 await pg.goto('http://127.0.0.1:9294/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(900);
 const o=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   fa.trigger(); let g=0; while(fa.active&&g<30000){fa.update(0.02);g++;}
   v.scene.updateMatrixWorld(true);
   const mid=m=>Array.from(m.elements).map(x=>(+x).toFixed(4)).join(',');
   const c=fa.lid.children[0];
   const pw=new T.Vector3().setFromMatrixPosition(c.matrixWorld);
   return {
     groupChildren: fa.lid.children.length,
     childType: c.type, childGeo: c.geometry? c.geometry.getAttribute('position').count : null,
     childPos: c.position.toArray().map(x=>+x.toFixed(4)),
     childMatrix: mid(c.matrix),
     childMatrixWorld: mid(c.matrixWorld),
     childWorldFromMatrix: pw.toArray().map(x=>+x.toFixed(4)),
     childGetWorld: c.getWorldPosition(new T.Vector3()).toArray().map(x=>+x.toFixed(4)),
     groupMatrixWorld: mid(fa.lid.matrixWorld),
     box3: (()=>{const bb=new T.Box3().setFromObject(c);return [bb.min.toArray().map(x=>+x.toFixed(4)),bb.max.toArray().map(x=>+x.toFixed(4))];})(),
   };
 });
 console.log(JSON.stringify(o,null,1));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
