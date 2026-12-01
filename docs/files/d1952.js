const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(9345,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1000,height:800});
 await pg.goto('http://127.0.0.1:9345/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 const parts=await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin; v.root.updateMatrixWorld(true);
   const X0=-0.963,X1=-0.055,Z0=0.631,Z1=1.104,Y0=1.638,Y1=2.147,out=[];
   v.root.traverse(o=>{ if(!o.isMesh||/^BATCH_/.test(o.name))return;
     const bb=new THREE.Box3().setFromObject(o);
     if(!(bb.min.x>X0&&bb.max.x<X1&&bb.min.y>Y0&&bb.max.y<Y1&&bb.min.z>Z0&&bb.max.z<Z1))return;
     out.push({n:o.name,tris:o.geometry.index?o.geometry.index.count/3:0,
       bb:[bb.min.toArray().map(x=>+x.toFixed(5)),bb.max.toArray().map(x=>+x.toFixed(5))]});});
   return out;});
 fs.writeFileSync('tools/qa/_scratch/round105/parts.json',JSON.stringify(parts));
 console.log('dump',parts.length,'parts');
 await b.close(); server.close();
})();
