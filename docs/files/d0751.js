// 精确计算 HMI 斜面（工装71）的主轴方向（PCA），确定斜面的长度/宽度方向
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9187,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9187/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(4);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);
  const mw=o.matrixWorld.clone();
  const geo=o.geometry, pos=geo.attributes.position, idx=geo.index;
  const ref=new THREE.Vector3(0.8310,0.5562,0).normalize();
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  // 收集所有斜面三角形的顶点（世界坐标，去重）
  const pts=[];const seen=new Set();
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    const ab=new THREE.Vector3().subVectors(vB,vA),ac=new THREE.Vector3().subVectors(vC,vA);
    n.crossVectors(ab,ac); if(n.length()<1e-9)continue; n.normalize();
    if(n.dot(ref)<0.9)continue;
    for(const p of [vA,vB,vC]){ p.applyMatrix4(mw); const k=`${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`; if(!seen.has(k)){seen.add(k);pts.push(p.clone());} }
  }
  L.push('斜面顶点数='+pts.length);
  // 中心
  const c=new THREE.Vector3();
  for(const p of pts)c.add(p);c.divideScalar(pts.length);
  L.push('中心=('+f(c.x)+','+f(c.y)+','+f(c.z)+')');
  // PCA：协方差矩阵
  let xx=0,yy=0,zz=0,xy=0,xz=0,yz=0;
  for(const p of pts){const dx=p.x-c.x,dy=p.y-c.y,dz=p.z-c.z;xx+=dx*dx;yy+=dy*dy;zz+=dz*dz;xy+=dx*dy;xz+=dx*dz;yz+=dy*dz;}
  const m=[[xx,xy,xz],[xy,yy,yz],[xz,yz,zz]];
  // 幂迭代求最大特征向量
  let e1=new THREE.Vector3(1,1,1).normalize();
  for(let it=0;it<200;it++){const v=new THREE.Vector3(m[0][0]*e1.x+m[0][1]*e1.y+m[0][2]*e1.z, m[1][0]*e1.x+m[1][1]*e1.y+m[1][2]*e1.z, m[2][0]*e1.x+m[2][1]*e1.y+m[2][2]*e1.z);v.normalize();if(v.dot(e1)>0.99999)break;e1=v;}
  L.push('主轴1(长度)=('+f(e1.x)+','+f(e1.y)+','+f(e1.z)+')');
  // 主轴2 = 法线 cross 主轴1
  const e2=new THREE.Vector3().crossVectors(ref,e1).normalize();
  L.push('主轴2(宽度)=('+f(e2.x)+','+f(e2.y)+','+f(e2.z)+')');
  // 主轴1 与水平夹角
  L.push('主轴1仰角='+f(Math.asin(Math.abs(e1.y))*180/Math.PI)+' deg');
  // 沿主轴1/2 的投影范围
  let mn1=1e9,mx1=-1e9,mn2=1e9,mx2=-1e9;
  for(const p of pts){const d1=p.x*e1.x+p.y*e1.y+p.z*e1.z;const d2=p.x*e2.x+p.y*e2.y+p.z*e2.z;mn1=Math.min(mn1,d1);mx1=Math.max(mx1,d1);mn2=Math.min(mn2,d2);mx2=Math.max(mx2,d2);}
  L.push('沿主轴1长度='+f(mx1-mn1)+' m, 沿主轴2宽度='+f(mx2-mn2)+' m');
  // 法线与主轴验证
  L.push('验证: e1·n='+f(e1.dot(ref))+', e2·n='+f(e2.dot(ref))+', e1·e2='+f(e1.dot(e2)));
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
