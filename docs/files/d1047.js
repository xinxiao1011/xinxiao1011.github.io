const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9233,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9233/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,400));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(3),L=[];
  const rc=new THREE.Raycaster();
  // 先隐藏补的盒子，看原始台面几何
  const added=[];v.scene.traverse(o=>{if(o.isMesh&&/^补_盒台盒子/.test(o.name)){added.push(o);o.visible=false;}});
  for(const [nm,x0] of [['第三格 x=-0.08',-0.0802],['中间 x=+0.11',0.1107],['第一格 x=+0.30',0.3004]]){
    L.push('=== '+nm+' ===');
    for(const dz of [-0.045,0,0.045]){
      let row=[];
      for(const dx of [-0.045,0,0.045]){
        rc.set(new THREE.Vector3(x0+dx,3.2,-1.2356+dz),new THREE.Vector3(0,-1,0));
        const h=rc.intersectObject(v.scene,true).filter(a=>a.object.isMesh&&!/^补_盒台盒子/.test(a.object.name))[0];
        row.push(h?f(h.point.y)+'@'+(h.object.name||'?').slice(0,14):'--');
      }
      L.push('  z'+(dz>=0?'+':'')+dz+' : '+row.join(' | '));
    }
  }
  added.forEach(o=>o.visible=true);
  return L.join('\n');
}));
await b.close();server.close();})();
