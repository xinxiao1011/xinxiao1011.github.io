// 详细探测斜面：区分大斜面 + 旋钮等凸起元素，找真正的显示矩形
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9192,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9192/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  // 法线方向
  const ref=new THREE.Vector3(0.8310,0.5562,0).normalize();
  // 收集所有三角形（不筛选法线），按法线聚类，看斜面有几个平面
  const groups=new Map();
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));if(n.length()<1e-9)continue;n.normalize();
    // 局部法线
    const ln=n.clone();
    const key=`${ln.x.toFixed(2)},${ln.y.toFixed(2)},${ln.z.toFixed(2)}`;
    if(!groups.has(key))groups.set(key,{n:ln,count:0});
    groups.get(key).count++;
  }
  // 按 count 排序输出前 8 个法线聚类
  const sorted=[...groups.entries()].sort((a,b)=>b[1].count-a[1].count);
  L.push('=== 工装71 三角面法线聚类（前8）===');
  for(const [k,g] of sorted.slice(0,8))L.push(`法线(${k}) 面数=${g.count}`);
  // 主斜面（法线≈ref）的世界范围（只统计主斜面）
  const vx=new THREE.Vector3();
  let mnX=1e9,mxX=-1e9,mnY=1e9,mxY=-1e9,mnZ=1e9,mxZ=-1e9, cnt=0;
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));if(n.length()<1e-9)continue;n.normalize();
    if(n.dot(ref)<0.95)continue;
    for(const p of [vA,vB,vC]){p.applyMatrix4(mw);if(p.x<mnX)mnX=p.x;if(p.x>mxX)mxX=p.x;if(p.y<mnY)mnY=p.y;if(p.y>mxY)mxY=p.y;if(p.z<mnZ)mnZ=p.z;if(p.z>mxZ)mxZ=p.z;cnt++;}
  }
  L.push('=== 主斜面(法线≈ref)世界范围 ===');
  L.push(`x=[${f(mnX)},${f(mxX)}] 宽=${f(mxX-mnX)}`);
  L.push(`y=[${f(mnY)},${f(mxY)}] 高=${f(mxY-mnY)}`);
  L.push(`z=[${f(mnZ)},${f(mxZ)}] 深=${f(mxZ-mnZ)}`);
  L.push(`顶点数=${cnt}`);
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
