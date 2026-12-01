// 精确定位旋钮：法线 (-0.559,0.829,0) 和 (0.572,-0.820,0) 的三角形（旋钮侧面）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9213,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9213/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  // 旋钮侧面法线（两个）
  const knobNs=[new THREE.Vector3(-0.559,0.829,0),new THREE.Vector3(0.572,-0.820,0)];
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  const pts=[];
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));if(n.length()<1e-9)continue;n.normalize();
    for(const kn of knobNs){ if(n.dot(kn)>0.8){ const ctr=vA.clone().add(vB).add(vC).multiplyScalar(1/3).applyMatrix4(mw); pts.push(ctr); break; } }
  }
  if(pts.length){
    let cx=0,cy=0,cz=0;for(const p of pts){cx+=p.x;cy+=p.y;cz+=p.z;}cx/=pts.length;cy/=pts.length;cz/=pts.length;
    let mnX=1e9,mxX=-1e9,mnY=1e9,mxY=-1e9,mnZ=1e9,mxZ=-1e9;
    for(const p of pts){mnX=Math.min(mnX,p.x);mxX=Math.max(mxX,p.x);mnY=Math.min(mnY,p.y);mxY=Math.max(mxY,p.y);mnZ=Math.min(mnZ,p.z);mxZ=Math.max(mxZ,p.z);}
    L.push(`旋钮顶点数=${pts.length}`);
    L.push(`中心=(${f(cx)},${f(cy)},${f(cz)})`);
    L.push(`范围 x=[${f(mnX)},${f(mxX)}] y=[${f(mnY)},${f(mxY)}] z=[${f(mnZ)},${f(mxZ)}]`);
    L.push(`尺寸 x=${f(mxX-mnX)} y=${f(mxY-mnY)} z=${f(mxZ-mnZ)}`);
  } else L.push('未找到旋钮');
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
