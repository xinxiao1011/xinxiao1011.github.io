// 完整探测工装71整体：所有三角形顶点世界范围 + 各部分法线，确定完整可视斜面区域
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9194,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9194/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const o=v.root.getObjectByName('工作台_工装71');
  o.updateWorldMatrix(true,false);const mw=o.matrixWorld.clone();
  const geo=o.geometry,pos=geo.attributes.position,idx=geo.index;
  // 工装71整体世界包围盒
  const bb=new THREE.Box3().setFromObject(o);
  L.push('工装71整体 worldBB:');
  L.push(`  center=(${f((bb.min.x+bb.max.x)/2)},${f((bb.min.y+bb.max.y)/2)},${f((bb.min.z+bb.max.z)/2)})`);
  L.push(`  min=(${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)}) max=(${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)})`);
  L.push(`  size=(${f(bb.max.x-bb.min.x)},${f(bb.max.y-bb.min.y)},${f(bb.max.z-bb.min.z)})`);
  const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3(),n=new THREE.Vector3();
  // 按法线聚类所有面，找所有大平面（斜面、底面、侧面、旋钮顶面）
  const groups=new Map();
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
    vA.fromBufferAttribute(pos,a);vB.fromBufferAttribute(pos,b);vC.fromBufferAttribute(pos,c);
    n.crossVectors(new THREE.Vector3().subVectors(vB,vA),new THREE.Vector3().subVectors(vC,vA));if(n.length()<1e-9)continue;n.normalize();
    const key=`${n.x.toFixed(2)},${n.y.toFixed(2)},${n.z.toFixed(2)}`;
    if(!groups.has(key))groups.set(key,{n:n.clone(),count:0});
    groups.get(key).count++;
  }
  const sorted=[...groups.entries()].sort((a,b)=>b[1].count-a[1].count);
  L.push('=== 法线聚类(前12, 面数>10)===');
  for(const [k,g] of sorted){ if(g.count>=10) L.push(`法线(${k}) 面数=${g.count}`); }
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
