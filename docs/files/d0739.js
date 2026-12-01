// 探测斜面上的旋钮（法线偏离主法线的小凸起）位置
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9197,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9197/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  const ref=new THREE.Vector3(0.8310,0.5562,0).normalize();
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  // 找法线偏离主法线>0.3 但仍在工装71内的三角形（旋钮侧面、顶面等），聚类位置
  const knobPts=[];
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));if(n.length()<1e-9)continue;n.normalize();
    // 旋钮顶面：法线接近主法线但位置在斜面下方区域(y<1.87)，或法线接近(0,0,1)/(0,0,-1)
    if(Math.abs(n.z)>0.9){ // 朝z的面（旋钮圆柱侧面/顶面）
      const ctr=vA.clone().add(vB).add(vC).multiplyScalar(1/3).applyMatrix4(mw);
      knobPts.push(ctr.clone());
    }
  }
  if(knobPts.length){
    let cx=0,cy=0,cz=0;for(const p of knobPts){cx+=p.x;cy+=p.y;cz+=p.z;}cx/=knobPts.length;cy/=knobPts.length;cz/=knobPts.length;
    let mnX=1e9,mxX=-1e9,mnY=1e9,mxY=-1e9,mnZ=1e9,mxZ=-1e9;
    for(const p of knobPts){mnX=Math.min(mnX,p.x);mxX=Math.max(mxX,p.x);mnY=Math.min(mnY,p.y);mxY=Math.max(mxY,p.y);mnZ=Math.min(mnZ,p.z);mxZ=Math.max(mxZ,p.z);}
    L.push(`旋钮类(法线近z轴)顶点数=${knobPts.length}`);
    L.push(`  中心=(${f(cx)},${f(cy)},${f(cz)})`);
    L.push(`  范围 x=[${f(mnX)},${f(mxX)}] y=[${f(mnY)},${f(mxY)}] z=[${f(mnZ)},${f(mxZ)}]`);
  } else L.push('未找到旋钮类面');
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
