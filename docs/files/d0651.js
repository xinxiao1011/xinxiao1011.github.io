const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9179,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9179/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(4);
  const g=n=>v.root.getObjectByName(n);
  for(const n of ['补_夹爪_指-1','补_夹爪_指1','补_夹爪_爪头-1','补_夹爪_爪头1']){
    const o=g(n);L.push(`${n} pos=(${f(o.position.x)},${f(o.position.y)},${f(o.position.z)})`);
  }
  // 指尖间隙（世界）
  const t1=g('补_夹爪_爪头1'),tm=g('补_夹爪_爪头-1');
  const c1=new THREE.Box3().setFromObject(t1).getCenter(new THREE.Vector3());
  const c2=new THREE.Box3().setFromObject(tm).getCenter(new THREE.Vector3());
  L.push('tip-gap-world='+f(c1.distanceTo(c2)));
  // 盒子世界尺寸
  const bb=new THREE.Box3().setFromObject(g('工作台_工装149'));
  L.push('box-world-size='+f(bb.max.x-bb.min.x)+','+f(bb.max.y-bb.min.y)+','+f(bb.max.z-bb.min.z));
  // 盒子台槽位凸台顶面
  const sl=new THREE.Box3().setFromObject(g('工作台_工装143'));
  L.push('slot143 top-y='+f(sl.max.y)+' center=('+f((sl.min.x+sl.max.x)/2)+','+f((sl.min.y+sl.max.y)/2)+','+f((sl.min.z+sl.max.z)/2)+')');
  return L.join('\n');
});
console.log(out);await b.close();server.close();})();
