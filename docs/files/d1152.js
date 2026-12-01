const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9246,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9246/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,400));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(4),L=[];
  const j6=v.root.getObjectByName('RIG_J6');
  L.push('RIG_J6 world pos=('+f(j6.getWorldPosition(new THREE.Vector3()).x)+','+f(j6.getWorldPosition(new THREE.Vector3()).y)+','+f(j6.getWorldPosition(new THREE.Vector3()).z)+')');
  const inv=new THREE.Matrix4().copy(j6.matrixWorld).invert();
  const names=['补_夹爪_蓝色本体','补_夹爪_指-1','补_夹爪_指1','补_夹爪_爪头-1','补_夹爪_爪头1','补_夹爪_法兰','补_夹爪_导向块','补_夹爪_过渡块','补_夹爪_气管接头'];
  for(const n of names){
    const o=v.root.getObjectByName(n); if(!o){L.push(n+' (缺)');continue;}
    // 先把世界包围盒 8 角变换回 J6 局部，取局部 AABB（近似，但够用）
    const g=new THREE.Box3().setFromObject(o); const lb=new THREE.Box3();
    for(let i=0;i<8;i++){const c=new THREE.Vector3(i&1?g.max.x:g.min.x,i&2?g.max.y:g.min.y,i&4?g.max.z:g.min.z).applyMatrix4(inv);lb.expandByPoint(c);}
    L.push(n.padEnd(16)+' J6局部 x['+f(lb.min.x)+','+f(lb.max.x)+'] y['+f(lb.min.y)+','+f(lb.max.y)+'] z['+f(lb.min.z)+','+f(lb.max.z)+']  size='+f(lb.max.x-lb.min.x)+'x'+f(lb.max.y-lb.min.y)+'x'+f(lb.max.z-lb.min.z));
    L.push('    localPos=('+f(o.position.x)+','+f(o.position.y)+','+f(o.position.z)+') parent='+(o.parent&&o.parent.name));
  }
  return L.join('\n');
}));
await b.close();server.close();})();
