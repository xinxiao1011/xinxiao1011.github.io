// 区分工装71的两个垂直斜面：正面屏幕斜面 + 右侧旋钮斜面
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9205,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9205/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  // 两个斜面法线（局部）
  const nA=new THREE.Vector3(0.831,0.556,0);   // 大斜面
  const nB=new THREE.Vector3(-0.556,0.831,0);  // 小斜面（旋钮）
  function measure(ref){
    let sx=0,sy=0,sz=0,sA=0,mnX=1e9,mxX=-1e9,mnY=1e9,mxY=-1e9,mnZ=1e9,mxZ=-1e9,cnt=0;
    for(let i=0;i<idx.count;i+=3){
      const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
      vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
      n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));const ar=n.length()/2;if(ar<1e-9)continue;n.normalize();
      if(n.dot(ref)<0.9)continue;
      const ctr=vA.clone().add(vB).add(vC).multiplyScalar(1/3).applyMatrix4(mw);
      sx+=ctr.x*ar;sy+=ctr.y*ar;sz+=ctr.z*ar;sA+=ar;cnt++;
      mnX=Math.min(mnX,ctr.x);mxX=Math.max(mxX,ctr.x);mnY=Math.min(mnY,ctr.y);mxY=Math.max(mxY,ctr.y);mnZ=Math.min(mnZ,ctr.z);mxZ=Math.max(mxZ,ctr.z);
    }
    if(sA<=0)return null;
    return {center:[sx/sA,sy/sA,sz/sA], extents:{x:[mnX,mxX],y:[mnY,mxY],z:[mnZ,mxZ]}, tris:cnt, area:sA};
  }
  const A=measure(nA), B=measure(nB);
  L.push('=== 斜面A 法线(0.831,0.556,0) 大斜面 ===');
  if(A){L.push(`中心=(${f(A.center[0])},${f(A.center[1])},${f(A.center[2])}) 三角数=${A.tris} 面积=${f(A.area)}`);
    L.push(`范围 x=[${f(A.extents.x[0])},${f(A.extents.x[1])}] y=[${f(A.extents.y[0])},${f(A.extents.y[1])}] z=[${f(A.extents.z[0])},${f(A.extents.z[1])}]`);
    L.push(`尺寸: x=${f(A.extents.x[1]-A.extents.x[0])} y=${f(A.extents.y[1]-A.extents.y[0])} z=${f(A.extents.z[1]-A.extents.z[0])}`);}
  L.push('=== 斜面B 法线(-0.556,0.831,0) 旋钮斜面 ===');
  if(B){L.push(`中心=(${f(B.center[0])},${f(B.center[1])},${f(B.center[2])}) 三角数=${B.tris} 面积=${f(B.area)}`);
    L.push(`范围 x=[${f(B.extents.x[0])},${f(B.extents.x[1])}] y=[${f(B.extents.y[0])},${f(B.extents.y[1])}] z=[${f(B.extents.z[0])},${f(B.extents.z[1])}]`);
    L.push(`尺寸: x=${f(B.extents.x[1]-B.extents.x[0])} y=${f(B.extents.y[1]-B.extents.y[0])} z=${f(B.extents.z[1]-B.extents.z[0])}`);}
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
