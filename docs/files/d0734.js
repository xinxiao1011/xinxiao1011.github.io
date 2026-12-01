const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9186,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:800});
await pg.goto('http://127.0.0.1:9186/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin; const L=[]; const f=n=>(+n).toFixed(4);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false); const mw=o.matrixWorld;
  const geo=o.geometry, pos=geo.attributes.position, idx=geo.index;
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3();
  const n=new THREE.Vector3(), c=new THREE.Vector3(), ab=new THREE.Vector3(), ac=new THREE.Vector3();
  const ref=new THREE.Vector3(0.8310,0.5562,0).normalize();
  // 收集所有接近斜面法线的三角形，输出其面心沿法线的深度（投影到法线方向），看有几层
  const depths=[];
  let minD=1e9,maxD=-1e9;
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),cc=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,cc);
    ab.subVectors(vB,vA);ac.subVectors(vC,vA);n.crossVectors(ab,ac);const area=n.length()/2;if(area<1e-9)continue;
    n.normalize();
    if(n.dot(ref)<0.7) continue;
    c.copy(vA).add(vB).add(vC).multiplyScalar(1/3).applyMatrix4(mw);
    depths.push({d:c.x*ref.x+c.y*ref.y+c.z*ref.z, c:[c.x,c.y,c.z], a:area});
    if(depths[depths.length-1].d<minD)minD=depths[depths.length-1].d;
    if(depths[depths.length-1].d>maxD)maxD=depths[depths.length-1].d;
  }
  L.push('slope-ish tris='+depths.length+' depth range=['+f(minD)+','+f(maxD)+'] span='+f(maxD-minD));
  // 按深度分桶看分布（找最外层表面）
  depths.sort((p,q)=>p.d-q.d);
  // 直方图 10 桶
  const N=10, hist=new Array(N).fill(0);
  for(const d of depths){ const k=Math.min(N-1,Math.floor((d.d-minD)/(maxD-minD)*N)); hist[k]+=d.a; }
  L.push('depth histogram (area) [outer->inner]: '+hist.map(x=>f(x)).join(','));
  // 最外层（d 最大）的三角形面心均值
  const outer=depths.filter(x=>x.d>maxD-0.01);
  let ox=0,oy=0,oz=0,oa=0;
  for(const x of outer){ox+=x.c[0]*x.a;oy+=x.c[1]*x.a;oz+=x.c[2]*x.a;oa+=x.a;}
  L.push('outer surface center=('+f(ox/oa)+','+f(oy/oa)+','+f(oz/oa)+') maxD='+f(maxD)+' cnt='+outer.length);
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
