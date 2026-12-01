// 确认主斜面精确中心 + 检查旋钮位置
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9193,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9193/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  const ref=new THREE.Vector3(0.8310,0.5562,0).normalize();
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  // 主斜面面积加权中心
  let sx=0,sy=0,sz=0,sA=0,mnX=1e9,mxX=-1e9,mnY=1e9,mxY=-1e9,mnZ=1e9,mxZ=-1e9;
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));const ar=n.length()/2;if(ar<1e-9)continue;n.normalize();
    if(n.dot(ref)<0.95)continue;
    const ctr=vA.clone().add(vB).add(vC).multiplyScalar(1/3).applyMatrix4(mw);
    sx+=ctr.x*ar;sy+=ctr.y*ar;sz+=ctr.z*ar;sA+=ar;
    mnX=Math.min(mnX,ctr.x);mxX=Math.max(mxX,ctr.x);mnY=Math.min(mnY,ctr.y);mxY=Math.max(mxY,ctr.y);mnZ=Math.min(mnZ,ctr.z);mxZ=Math.max(mxZ,ctr.z);
  }
  L.push('主斜面面积加权中心=('+f(sx/sA)+','+f(sy/sA)+','+f(sz/sA)+')');
  L.push('主斜面包围盒中心=('+f((mnX+mxX)/2)+','+f((mnY+mxY)/2)+','+f((mnZ+mxZ)/2)+')');
  L.push('主斜面范围 x=['+f(mnX)+','+f(mxX)+'] y=['+f(mnY)+','+f(mxY)+'] z=['+f(mnZ)+','+f(mxZ)+']');
  L.push('尺寸: 宽(z)='+f(mxZ-mnZ)+' 高(slope)='+f(Math.sqrt((mxX-mnX)**2+(mxY-mnY)**2)));
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
