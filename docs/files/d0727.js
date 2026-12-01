// 完整分析工装71所有平面：法线聚类 + 每个面的中心/尺寸/面积
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9210,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9210/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  // 按法线（精确到0.1）聚类
  const groups=new Map();
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));const ar=n.length()/2;if(ar<1e-9)continue;n.normalize();
    const key=`${n.x.toFixed(1)},${n.y.toFixed(1)},${n.z.toFixed(1)}`;
    if(!groups.has(key))groups.set(key,{n:n.clone(),area:0,cx:0,cy:0,cz:0,tris:0});
    const g=groups.get(key);
    const ctr=vA.clone().add(vB).add(vC).multiplyScalar(1/3).applyMatrix4(mw);
    g.area+=ar;g.cx+=ctr.x*ar;g.cy+=ctr.y*ar;g.cz+=ctr.z*ar;g.tris++;
  }
  const sorted=[...groups.values()].sort((a,b)=>b.area-a.area);
  L.push('=== 工装71 平面聚类（按面积降序）===');
  for(const g of sorted.slice(0,15)){
    L.push(`法线(${f(g.n.x)},${f(g.n.y)},${f(g.n.z)}) 面积=${f(g.area)} 面数=${g.tris} 中心=(${f(g.cx/g.area)},${f(g.cy/g.area)},${f(g.cz/g.area)})`);
  }
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
