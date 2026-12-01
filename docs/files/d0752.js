// 精确找斜面的矩形角点：沿法线方向投影，找最外层顶点 + 用斜边方向精确定位矩形
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9188,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9188/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(4);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  const ref=new THREE.Vector3(0.8310,0.5562,0).normalize();
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  const pts=[];const seen=new Set();
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));if(n.length()<1e-9)continue;n.normalize();
    if(n.dot(ref)<0.9)continue;
    for(const p of [vA,vB,vC]){p.applyMatrix4(mw);const k=p.x.toFixed(3)+','+p.y.toFixed(3)+','+p.z.toFixed(3);if(!seen.has(k)){seen.add(k);pts.push(p.clone());}}
  }
  // 中心
  const c=new THREE.Vector3();for(const p of pts)c.add(p);c.divideScalar(pts.length);
  L.push('中心=('+f(c.x)+','+f(c.y)+','+f(c.z)+')');
  // 宽度方向 = 法线 × 世界Y(0,1,0)，但需要确保在斜面平面内且大致水平
  // 斜面平面内与水平面交线方向 = 垂直于法线且垂直于Y轴
  const eY=new THREE.Vector3(0,1,0);
  const eWidth=new THREE.Vector3().crossVectors(ref,eY).normalize(); // 水平宽度方向
  L.push('水平宽度方向 eW=('+f(eWidth.x)+','+f(eWidth.y)+','+f(eWidth.z)+')');
  // 长度方向 = 法线 × 宽度方向
  const eLen=new THREE.Vector3().crossVectors(ref,eWidth).normalize();
  L.push('长度方向 eL=('+f(eLen.x)+','+f(eLen.y)+','+f(eLen.z)+') 仰角='+f(Math.asin(eLen.y)*180/Math.PI)+'deg');
  // 投影范围
  let mnW=1e9,mxW=-1e9,mnL=1e9,mxL=-1e9;
  for(const p of pts){const dw=p.x*eWidth.x+p.y*eWidth.y+p.z*eWidth.z;const dl=p.x*eLen.x+p.y*eLen.y+p.z*eLen.z;mnW=Math.min(mnW,dw);mxW=Math.max(mxW,dw);mnL=Math.min(mnL,dl);mxL=Math.max(mxL,dl);}
  L.push('宽度范围=['+f(mnW)+','+f(mxW)+'] = '+f(mxW-mnW)+' m');
  L.push('长度范围=['+f(mnL)+','+f(mxL)+'] = '+f(mxL-mnL)+' m');
  // 四个角点（中心 + eW*半宽 ± eL*半长）
  const hw=(mxW-mnW)/2, hl=(mxL-mnL)/2;
  const cW=(mnW+mxW)/2, cL=(mnL+mxL)/2;
  const corner=(sw,sl)=>{const p=c.clone().add(eWidth.clone().multiplyScalar(sw*hw)).add(eLen.clone().multiplyScalar(sl*hl));return '('+f(p.x)+','+f(p.y)+','+f(p.z)+')';};
  L.push('四角: TL'+corner(-1,1)+' TR'+corner(1,1)+' BL'+corner(-1,-1)+' BR'+corner(1,-1));
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
