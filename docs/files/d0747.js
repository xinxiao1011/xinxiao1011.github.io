const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9187,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:800});
await pg.goto('http://127.0.0.1:9187/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin; const L=[]; const f=n=>(+n).toFixed(4);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false); const mw=o.matrixWorld;
  const geo=o.geometry, pos=geo.attributes.position, idx=geo.index;
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3();
  const n=new THREE.Vector3(), c=new THREE.Vector3(), ab=new THREE.Vector3(), ac=new THREE.Vector3();
  const ref=new THREE.Vector3(0.8310,0.5562,0).normalize();
  // up/right 基
  const up=new THREE.Vector3(-0.5562,0.8310,0), right=new THREE.Vector3(0,0,-1);
  // 收集斜面三角形：深度 + up/right 坐标
  const tris=[];
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),cc=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,cc);
    ab.subVectors(vB,vA);ac.subVectors(vC,vA);n.crossVectors(ab,ac);const area=n.length()/2;if(area<1e-9)continue;
    n.normalize();
    if(n.dot(ref)<0.7) continue;
    c.copy(vA).add(vB).add(vC).multiplyScalar(1/3).applyMatrix4(mw);
    const d=c.x*ref.x+c.y*ref.y+c.z*ref.z;
    const u=(c.x*up.x+c.y*up.y+c.z*up.z), r=(c.x*right.x+c.y*right.y+c.z*right.z);
    tris.push({d,u,r,a:area});
  }
  // 找"屏幕"：深度在中间带宽内的面（排除最外的旋钮和最内的深陷），
  // 用密度峰值法：把深度分成 40 桶找面积最大的连续带
  let minD=1e9,maxD=-1e9; for(const t of tris){if(t.d<minD)minD=t.d;if(t.d>maxD)maxD=t.d;}
  const NB=40, hist=new Array(NB).fill(0);
  for(const t of tris){const k=Math.min(NB-1,Math.floor((t.d-minD)/(maxD-minD)*NB));hist[k]+=t.a;}
  // 找面积最大的单桶
  let peak=-1,peakA=-1; for(let k=0;k<NB;k++) if(hist[k]>peakA){peakA=hist[k];peak=k;}
  const d0=minD+(maxD-minD)*peak/NB, d1=minD+(maxD-minD)*(peak+1)/NB;
  L.push('screen depth band=('+f(d0)+','+f(d1)+') peakArea='+f(peakA)+' at bin '+peak+'/'+NB);
  // 该带内的三角形中心
  let sx=0,sy=0,sz=0,sa=0, minU=1e9,maxU=-1e9,minR=1e9,maxR=-1e9;
  for(const t of tris){
    if(t.d<d0||t.d>d1)continue;
    // 中心世界坐标反算
    const cx=t.d*ref.x, cy=t.d*ref.y, cz=t.d*ref.z;
    // 世界坐标 = d*ref + u*up + r*right
    const wx=d0*ref.x+t.u*up.x+t.r*right.x;
    const wy=d0*ref.y+t.u*up.y+t.r*right.y;
    const wz=d0*ref.z+t.u*up.z+t.r*right.z;
    sx+=wx*t.a;sy+=wy*t.a;sz+=wz*t.a;sa+=t.a;
    if(t.u<minU)minU=t.u;if(t.u>maxU)maxU=t.u;
    if(t.r<minR)minR=t.r;if(t.r>maxR)maxR=t.r;
  }
  L.push('screen center=('+f(sx/sa)+','+f(sy/sa)+','+f(sz/sa)+')');
  L.push('screen up range=['+f(minU)+','+f(maxU)+'] h='+f(maxU-minU));
  L.push('screen right range=['+f(minR)+','+f(maxR)+'] w='+f(maxR-minR));
  L.push('screen depth d0='+f(d0));
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
