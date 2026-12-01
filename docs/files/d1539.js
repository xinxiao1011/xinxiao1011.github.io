const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9191,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:800});
await pg.goto('http://127.0.0.1:9191/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin; const L=[]; const f=n=>(+n).toFixed(4);
  const o=v.root.getObjectByName('工作台_工装45');
  if(!o){return 'NOT FOUND';}
  const bb=new THREE.Box3().setFromObject(o);
  L.push('name='+o.name+' type='+o.type);
  L.push('worldBB.min=('+f(bb.min.x)+','+f(bb.min.y)+','+f(bb.min.z)+')');
  L.push('worldBB.max=('+f(bb.max.x)+','+f(bb.max.y)+','+f(bb.max.z)+')');
  L.push('size=('+f(bb.max.x-bb.min.x)+','+f(bb.max.y-bb.min.y)+','+f(bb.max.z-bb.min.z)+')');
  L.push('center=('+f((bb.min.x+bb.max.x)/2)+','+f((bb.min.y+bb.max.y)/2)+','+f((bb.min.z+bb.max.z)/2)+')');
  // 附近部件（<0.6m）
  const near=[];
  v.root.traverse(x=>{ if(!x.isMesh||x===o)return; const b2=new THREE.Box3().setFromObject(x); if(b2.intersectsBox(bb.clone().expandByScalar(0.5))) near.push(x.name); });
  L.push('near parts: '+near.join(', '));
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
