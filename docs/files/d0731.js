// 找斜面A的四个角点（排除旋钮，只取法线精确匹配的顶点）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9212,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9212/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(4);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  const ref=new THREE.Vector3(0.830,0.557,0).normalize();
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  // 用严格阈值 dot>0.99 取纯斜面主体顶点（排除旋钮）
  const pts=[];const seen=new Set();
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));if(n.length()<1e-9)continue;n.normalize();
    if(n.dot(ref)<0.99)continue;
    for(const p of [vA,vB,vC]){p.applyMatrix4(mw);const k=`${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`;if(!seen.has(k)){seen.add(k);pts.push(p.clone());}}
  }
  L.push('纯斜面顶点数='+pts.length);
  // 找四个角：x最小/最大、y最小/最大、z最小/最大的组合
  let mnX=1e9,mxX=-1e9,mnY=1e9,mxY=-1e9,mnZ=1e9,mxZ=-1e9;
  for(const p of pts){mnX=Math.min(mnX,p.x);mxX=Math.max(mxX,p.x);mnY=Math.min(mnY,p.y);mxY=Math.max(mxY,p.y);mnZ=Math.min(mnZ,p.z);mxZ=Math.max(mxZ,p.z);}
  L.push(`x=[${f(mnX)},${f(mxX)}] y=[${f(mnY)},${f(mxY)}] z=[${f(mnZ)},${f(mxZ)}]`);
  // 找四个角点（组合极值）
  const corners=[];
  for(const p of pts){
    if((Math.abs(p.z-mnZ)<0.01||Math.abs(p.z-mxZ)<0.01) && (Math.abs(p.x-mnX)<0.01||Math.abs(p.x-mxX)<0.01||Math.abs(p.y-mnY)<0.01||Math.abs(p.y-mxY)<0.01)){
      corners.push(p.clone());
    }
  }
  // 输出角点（去重后）
  const uc=[];for(const p of corners){if(!uc.some(q=>q.distanceTo(p)<0.02))uc.push(p);}
  L.push(`角点数=${uc.length}`);
  for(const p of uc)L.push(`  角(${f(p.x)},${f(p.y)},${f(p.z)})`);
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
