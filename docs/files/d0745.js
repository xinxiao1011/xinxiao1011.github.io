const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9180,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9180/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(4);
  const o=v.root.getObjectByName('工作台_工装71');
  if(!o){return 'NOT FOUND 工作台_工装71';}
  // 找到其下的 mesh
  let mesh=null;
  o.traverse(x=>{ if(x.isMesh && !mesh) mesh=x; });
  L.push('name='+o.name+' type='+o.type);
  L.push('obj.position=('+f(o.position.x)+','+f(o.position.y)+','+f(o.position.z)+')');
  L.push('obj.rotation=('+f(o.rotation.x)+','+f(o.rotation.y)+','+f(o.rotation.z)+')');
  L.push('obj.scale=('+f(o.scale.x)+','+f(o.scale.y)+','+f(o.scale.z)+')');
  // 世界包围盒
  const bb=new THREE.Box3().setFromObject(o);
  L.push('worldBB.min=('+f(bb.min.x)+','+f(bb.min.y)+','+f(bb.min.z)+')');
  L.push('worldBB.max=('+f(bb.max.x)+','+f(bb.max.y)+','+f(bb.max.z)+')');
  L.push('worldBB.size=('+f(bb.max.x-bb.min.x)+','+f(bb.max.y-bb.min.y)+','+f(bb.max.z-bb.min.z)+')');
  L.push('worldBB.center=('+f((bb.min.x+bb.max.x)/2)+','+f((bb.min.y+bb.max.y)/2)+','+f((bb.min.z+bb.max.z)/2)+')');
  // mesh 几何信息
  if(mesh){
    L.push('mesh.name='+mesh.name);
    L.push('mesh.position=('+f(mesh.position.x)+','+f(mesh.position.y)+','+f(mesh.position.z)+')');
    L.push('mesh.rotation=('+f(mesh.rotation.x)+','+f(mesh.rotation.y)+','+f(mesh.rotation.z)+')');
    L.push('mesh.scale=('+f(mesh.scale.x)+','+f(mesh.scale.y)+','+f(mesh.scale.z)+')');
    const g=mesh.geometry;
    L.push('geo.indexed='+(g.index?true:false)+' verts='+g.attributes.position.count);
    if(g.attributes.normal){
      const n=g.attributes.normal; L.push('has-normal=true count='+n.count);
    } else L.push('has-normal=false');
  }
  // 采样三角形，统计面法线朝向，找出斜面主法线
  const results=[];
  if(mesh && mesh.geometry.attributes.position){
    const geo=mesh.geometry;
    const pos=geo.attributes.position;
    const hasIdx=!!geo.index;
    const idx=geo.index;
    // 面法线直方图（累积面积加权）
    const buckets={};
    let triCount=0;
    const vA=new THREE.Vector3(),vB=new THREE.Vector3(),vC=new THREE.Vector3();
    const normal=new THREE.Vector3(),center=new THREE.Vector3();
    const step = hasIdx ? idx.count : pos.count;
    const maxTri = Math.min(step, 200000);
    for(let i=0;i<maxTri;i+=3){
      const a=hasIdx?idx.getX(i):i, b=hasIdx?idx.getX(i+1):i+1, c=hasIdx?idx.getX(i+2):i+2;
      vA.fromBufferAttribute(pos,a); vB.fromBufferAttribute(pos,b); vC.fromBufferAttribute(pos,c);
      // 三角形中心（局部）
      center.copy(vA).add(vB).add(vC).multiplyScalar(1/3);
      // 法线
      const ab=new THREE.Vector3().subVectors(vB,vA), ac=new THREE.Vector3().subVectors(vC,vA);
      normal.crossVectors(ab,ac);
      const area=normal.length()/2;
      if(area<1e-9) continue;
      normal.normalize();
      triCount++;
      // 按朝向归类（近似主方向）
      const key = Math.round(normal.x)+','+Math.round(normal.y)+','+Math.round(normal.z);
      if(!buckets[key]) buckets[key]={n:new THREE.Vector3(0,0,0),area:0,cx:0,cy:0,cz:0,cnt:0};
      buckets[key].n.addScaledVector(normal,area);
      buckets[key].area+=area;
      buckets[key].cx+=center.x*area; buckets[key].cy+=center.y*area; buckets[key].cz+=center.z*area;
      buckets[key].cnt++;
    }
    L.push('triCount='+triCount);
    // 排序取面积最大的几个朝向
    const arr=Object.values(buckets).sort((p,q)=>q.area-p.area);
    L.push('--- top face directions (area-weighted) ---');
    for(let k=0;k<Math.min(arr.length,8);k++){
      const bkt=arr[k];
      const n=bkt.n.clone().normalize();
      L.push('dir['+k+'] n=('+f(n.x)+','+f(n.y)+','+f(n.z)+') area='+f(bkt.area)+' cnt='+bkt.cnt+' center=('+f(bkt.cx/bkt.area)+','+f(bkt.cy/bkt.area)+','+f(bkt.cz/bkt.area)+')');
    }
    // 保存到 window 供后续用
    window.__hmiMesh = mesh;
    window.__hmiData = arr;
  }
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
