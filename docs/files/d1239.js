const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9225,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9225/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,500));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(3),L=[];
  const g=v.scene.getObjectByName('下料机械手');
  const gb=new THREE.Box3().setFromObject(g);
  L.push('新机 bbox x['+f(gb.min.x)+','+f(gb.max.x)+'] y['+f(gb.min.y)+','+f(gb.max.y)+'] z['+f(gb.min.z)+','+f(gb.max.z)+']');
  // 与场景其它所有 mesh 求交（跳过自身）
  const hits=[];
  v.meshes.forEach(m=>{
    if(!m.isMesh||!m.geometry) return;
    if(m.parent===g) return;
    const bb=new THREE.Box3().setFromObject(m);
    if(bb.isEmpty()) return;
    if(gb.intersectsBox(bb)){
      const ov=gb.clone().intersect(bb); const s=ov.getSize(new THREE.Vector3());
      hits.push(m.name+' 重叠 '+f(s.x*1000)+'x'+f(s.y*1000)+'x'+f(s.z*1000)+' mm');
    }
  });
  L.push('与其它部件重叠数='+hits.length);
  hits.slice(0,20).forEach(h=>L.push('  '+h));
  return L.join('\n');
}));
await b.close();server.close();})();
