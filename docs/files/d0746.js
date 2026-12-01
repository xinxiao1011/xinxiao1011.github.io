const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9181,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9181/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(4);
  const o=v.root.getObjectByName('工作台_工装71');
  // 父级链
  let p=o.parent, chain=[];
  while(p){ chain.push(p.name+' ('+p.type+')'); p=p.parent; }
  L.push('parent-chain: '+chain.join(' < '));
  o.updateWorldMatrix(true,false);
  const mw=o.matrixWorld.clone();
  L.push('matrixWorld columns:');
  const e=mw.elements;
  for(let r=0;r<4;r++) L.push('  ['+f(e[r])+','+f(e[r+4])+','+f(e[r+8])+','+f(e[r+12])+']');
  // 取斜面主三角形集合（局部法线≈(0.831,0.556,0) 的面），找其世界坐标中心与法线
  const geo=o.geometry, pos=geo.attributes.position, idx=geo.index;
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3();
  const n=new THREE.Vector3(), ctr=new THREE.Vector3();
  // 收集斜面三角形（局部法线点积 > 0.9 与 (0.831,0.556,0)）
  const ref=new THREE.Vector3(0.8310,0.5562,0).normalize();
  let sumCx=0,sumCy=0,sumCz=0,sumA=0, minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9,minZ=1e9,maxZ=-1e9;
  const vx=new THREE.Vector3(),vy=new THREE.Vector3(),vz=new THREE.Vector3();
  const vn=new THREE.Vector3();
  let cnt=0;
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    const ab=new THREE.Vector3().subVectors(vB,vA),ac=new THREE.Vector3().subVectors(vC,vA);
    n.crossVectors(ab,ac); const area=n.length()/2; if(area<1e-9)continue;
    n.normalize();
    if(n.dot(ref)<0.9) continue;
    cnt++;
    ctr.copy(vA).add(vB).add(vC).multiplyScalar(1/3);
    // 转世界
    ctr.applyMatrix4(mw);
    sumCx+=ctr.x*area;sumCy+=ctr.y*area;sumCz+=ctr.z*area;sumA+=area;
    if(ctr.x<minX)minX=ctr.x; if(ctr.x>maxX)maxX=ctr.x;
    if(ctr.y<minY)minY=ctr.y; if(ctr.y>maxY)maxY=ctr.y;
    if(ctr.z<minZ)minZ=ctr.z; if(ctr.z>maxZ)maxZ=ctr.z;
  }
  L.push('slope triangles cnt='+cnt);
  if(sumA>0){
    const cx=sumCx/sumA, cy=sumCy/sumA, cz=sumCz/sumA;
    L.push('slope world center=('+f(cx)+','+f(cy)+','+f(cz)+')');
    L.push('slope world extents x=['+f(minX)+','+f(maxX)+'] y=['+f(minY)+','+f(maxY)+'] z=['+f(minZ)+','+f(maxZ)+']');
    // 世界法线
    vn.copy(ref).transformDirection(mw).normalize();
    L.push('slope world normal=('+f(vn.x)+','+f(vn.y)+','+f(vn.z)+')');
    L.push('slope tilt angle from horizontal = '+f(Math.asin(Math.abs(vn.y))*180/Math.PI)+' deg');
  }
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
