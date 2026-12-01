const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9248,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9248/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,400));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(4),L=[];
  v.scene.traverse(o=>{ if(/^补_盒台盒子/.test(o.name)){ const bb=new THREE.Box3().setFromObject(o);
    L.push(o.name+' visible='+o.visible+' y['+f(bb.min.y)+','+f(bb.max.y)+'] x['+f(bb.min.x)+','+f(bb.max.x)+'] z['+f(bb.min.z)+','+f(bb.max.z)+']');}});
  L.push('cassetteBox='+((v.cassetteBox||[]).length)+' cassetteBoxKeep='+((v.cassetteBoxKeep||[]).length));
  // 盒台三格：每格中心向下射线（排除补盒），看真实可坐面
  return L.join('\n');
}));
await b.close();server.close();})();
