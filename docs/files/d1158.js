const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9224,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1100,height:850});
await pg.goto('http://127.0.0.1:9224/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,500));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(3),L=[];
  (v.labels||[]).forEach(l=>{
    const bb=l.mesh.geometry.boundingBox||(()=>{l.mesh.geometry.computeBoundingBox();return l.mesh.geometry.boundingBox;})();
    const c=bb.getCenter(new THREE.Vector3()); l.mesh.localToWorld(c);
    L.push((l.spec.text||'?')+' ['+(l.spec.tag||'-')+'] mesh='+l.mesh.name+' center=('+f(c.x)+','+f(c.y)+','+f(c.z)+')');
  });
  return L.join('\n');
}));
await b.close();server.close();})();
