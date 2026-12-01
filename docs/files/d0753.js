// PCA 精确测量斜面A（法线0.83,0.557,0）的实际矩形边方向
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9211,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9211/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(4);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  const ref=new THREE.Vector3(0.830,0.557,0).normalize();
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  // 收集斜面A顶点（世界坐标，去重）
  const pts=[];const seen=new Set();
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));if(n.length()<1e-9)continue;n.normalize();
    if(n.dot(ref)<0.95)continue;
    for(const p of [vA,vB,vC]){p.applyMatrix4(mw);const k=`${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`;if(!seen.has(k)){seen.add(k);pts.push(p.clone());}}
  }
  L.push('斜面A顶点数='+pts.length);
  const c=new THREE.Vector3();for(const p of pts)c.add(p);c.divideScalar(pts.length);
  L.push('中心=('+f(c.x)+','+f(c.y)+','+f(c.z)+')');
  // 找距离中心最远的顶点（确定长轴端点）
  let far=null,farD=0;
  for(const p of pts){const d=p.distanceTo(c);if(d>farD){farD=d;far=p;}}
  L.push('最远点=('+f(far.x)+','+f(far.y)+','+f(far.z)+') 距离='+f(farD));
  // 长轴方向 = far - c 归一化
  const longAxis=far.clone().sub(c).normalize();
  L.push('长轴方向=('+f(longAxis.x)+','+f(longAxis.y)+','+f(longAxis.z)+')');
  // 短轴 = 法线 × 长轴
  const shortAxis=new THREE.Vector3().crossVectors(ref,longAxis).normalize();
  L.push('短轴方向=('+f(shortAxis.x)+','+f(shortAxis.y)+','+f(shortAxis.z)+')');
  // 沿长短轴的投影范围
  let mnL=1e9,mxL=-1e9,mnS=1e9,mxS=-1e9;
  for(const p of pts){const dl=p.x*longAxis.x+p.y*longAxis.y+p.z*longAxis.z;const ds=p.x*shortAxis.x+p.y*shortAxis.y+p.z*shortAxis.z;mnL=Math.min(mnL,dl);mxL=Math.max(mxL,dl);mnS=Math.min(mnS,ds);mxS=Math.max(mxS,ds);}
  L.push('长轴长度='+f(mxL-mnL)+' 短轴长度='+f(mxS-mnS));
  L.push('长轴仰角='+f(Math.asin(longAxis.y)*180/Math.PI)+'deg');
  // 长轴的水平分量方向（z 还是 x）
  L.push('长轴z分量='+f(longAxis.z)+' 长轴x分量='+f(longAxis.x));
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
