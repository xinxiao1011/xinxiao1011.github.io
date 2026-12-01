const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9252,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:800,height:600});
await pg.goto('http://127.0.0.1:9252/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,300));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(4),L=[];
  L.push('viewer.belt keys='+(v.belt?Object.keys(v.belt).join(','):'null'));
  if(v.belt) L.push('belt.paused='+v.belt.paused+' y='+(v.belt.y!==undefined?v.belt.y:'-'));
  v.scene.traverse(o=>{ if(!o.isMesh) return; const bb=new THREE.Box3().setFromObject(o);
    if(bb.max.y>2.02&&bb.max.y<2.32&&bb.min.y>1.99)
      L.push((o.name||'(匿名)').padEnd(18)+' y['+f(bb.min.y)+','+f(bb.max.y)+'] x['+f(bb.min.x)+','+f(bb.max.x)+'] z['+f(bb.min.z)+','+f(bb.max.z)+'] vis='+o.visible+' parent='+(o.parent?o.parent.name||'(匿名)':'?'));});
  return L.join('\n');
}));
await b.close();server.close();})();
