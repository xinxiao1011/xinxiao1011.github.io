// 默认视角：沿相机→锚点射线，看谁挡在前面
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const KEY=process.argv[2]||'加热台';
(async()=>{
await new Promise(r=>server.listen(9189,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9189/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{window.__twin.setAutoRotate(false);});
await new Promise(r=>setTimeout(r,1400));
const out=await pg.evaluate(async (KEY)=>{
  const THREE=await import('./lib/three.module.min.js');
  const t=window.__twin,L=t.labels.find(x=>x.spec.text.includes(KEY));
  if(!L) return {err:'no label'};
  const orig=[];
  t.root.traverse(o=>{ if(o.isMesh&&!o.userData.isBatch){ orig.push(o); o.visible=true; } });
  t.root.updateMatrixWorld(true);
  const c=t.camera;
  const me=L.mesh.matrixWorld.elements,bb=L.bb;
  const results=[];
  for(const [lx,ly,lz] of [[(bb.min.x+bb.max.x)/2,bb.max.y,(bb.min.z+bb.max.z)/2],[(bb.min.x+bb.max.x)/2,(bb.min.y+bb.max.y)/2,(bb.min.z+bb.max.z)/2]]){
    const A=new THREE.Vector3(me[0]*lx+me[4]*ly+me[8]*lz+me[12], me[1]*lx+me[5]*ly+me[9]*lz+me[13], me[2]*lx+me[6]*ly+me[10]*lz+me[14]);
    const dir=A.clone().sub(c.position).normalize();
    const ray=new THREE.Raycaster(c.position.clone(),dir,0.001,100);
    const hits=ray.intersectObjects(orig,false).slice(0,6).map(h=>({n:h.object.name,d:+h.distance.toFixed(3)}));
    results.push({pt:A.toArray().map(v=>+v.toFixed(2)),dist:+A.distanceTo(c.position).toFixed(3),hits});
  }
  return {cam:c.position.toArray().map(v=>+v.toFixed(2)),results};
},KEY);
console.log(JSON.stringify(out,null,1));
await b.close();server.close();
})();
