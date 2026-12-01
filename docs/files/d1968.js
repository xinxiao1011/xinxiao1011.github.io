const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9139,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9139/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async()=>{
  const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
  v.setAnimationPlaying(false);
  const j1=v.root.getObjectByName('RIG_J1'), j2=v.root.getObjectByName('RIG_J2');
  const perf=q=>{j1.rotation.set(0,q,0);j2.rotation.set(0,0,0);j2.updateMatrixWorld(true);
    const r={};
    for(const n of ['工作台_工装04','机械臂_大臂02','机械臂_大臂01']){
      const m=v.root.getObjectByName(n);const bb=new THREE.Box3().setFromObject(m);
      r[n]=[+bb.min.y.toFixed(3),+bb.max.y.toFixed(3),+bb.min.x.toFixed(3),+bb.max.x.toFixed(3)];}
    return r;};
  const a=perf(0);
  j1.rotation.set(0,0,0);j2.rotation.set(-0.7,0,0);j2.updateMatrixWorld(true);
  const r2={};
  for(const n of ['工作台_工装04','机械臂_大臂02','机械臂_大臂01']){
    const m=v.root.getObjectByName(n);const bb=new THREE.Box3().setFromObject(m);
    r2[n]=[+bb.min.y.toFixed(3),+bb.max.y.toFixed(3),+bb.min.x.toFixed(3),+bb.max.x.toFixed(3)];}
  return {a,r2};
});
console.log('J2=0   :', JSON.stringify(out.a));
console.log('J2=-0.7:', JSON.stringify(out.r2));
await b.close();server.close();})();
