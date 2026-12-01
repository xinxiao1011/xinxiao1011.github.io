// 在指定机位对画面做网格射线，输出命中的原始 mesh 名 + 世界坐标
// node ray_grid.js "x,y,z" dist ax ay az [nx] [ny]
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const T=process.argv[2]||'-0.443,1.90,0.871';
const DIST=parseFloat(process.argv[3]||'0.45');
const AX=parseFloat(process.argv[4]||'0.95'),AY=parseFloat(process.argv[5]||'-0.1'),AZ=parseFloat(process.argv[6]||'0.25');
const NX=parseInt(process.argv[7]||'9'),NY=parseInt(process.argv[8]||'11');
(async()=>{await new Promise(r=>server.listen(9201,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:900});
await pg.goto('http://127.0.0.1:9201/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async(T,DIST,AX,AY,AZ,NX,NY)=>{
  const THREE=await import('/lib/three.module.min.js');
  const v=window.__twin; v.setAutoRotate(false);
  const [x,y,z]=T.split(',').map(Number);
  const t=new THREE.Vector3(x,y,z);
  const dir=new THREE.Vector3(AX,AY,AZ).normalize();
  v.controls.minDistance=0.001;v.controls.maxDistance=1e4;
  v.camera.position.copy(t.clone().addScaledVector(dir,DIST));
  v.controls.target.copy(t);v.camera.updateProjectionMatrix();v.controls.update();
  v.camera.updateMatrixWorld(true);v.scene.updateMatrixWorld(true);
  // 隐藏合批件，显示原始件 —— 才能拿到部件名
  v.scene.traverse(o=>{
    if(!o.isMesh)return;
    if(/^BATCH_/.test(o.name)) o.visible=false;
    else if(!o.name.startsWith('补_') && !o.name.startsWith('下料机械手') && !o.name.startsWith('回旋式')) o.visible=true;
    else o.visible=true;
  });
  v.scene.updateMatrixWorld(true);
  const meshes=[];
  v.scene.traverse(o=>{ if(o.isMesh && o.visible) meshes.push(o); });
  const ray=new THREE.Raycaster();
  const grid=[];
  const seen={};
  for(let j=0;j<NY;j++){
    const row=[];
    for(let i=0;i<NX;i++){
      const ndc=new THREE.Vector2((i+0.5)/NX*2-1, -((j+0.5)/NY*2-1));
      ray.setFromCamera(ndc,v.camera);
      const hits=ray.intersectObjects(meshes,false);
      const h=hits[0];
      let nm=h&&h.object.name?h.object.name:'-';
      const key=nm;
      seen[key]=(seen[key]||0)+1;
      row.push({n:nm, p:h?h.point.toArray().map(q=>+q.toFixed(3)):null});
    }
    grid.push(row);
  }
  return {grid,seen,cam:v.camera.position.toArray().map(q=>+q.toFixed(3))};
},T,DIST,AX,AY,AZ,NX,NY);
const short=n=>n.replace('工作台_工装','G').replace('下料机械手 · ','U:').replace('补_夹爪_','C:').replace('回旋式点胶阀 · ','D:').slice(0,11);
console.log('cam',out.cam.join(','));
console.log('--- 命中名字地图 (列=左→右, 行=上→下) ---');
out.grid.forEach((row,j)=>console.log(String(j).padStart(2,'0')+' | '+row.map(c=>short(c.n).padEnd(11)).join('')));
console.log('--- 名字统计 ---');
console.log(Object.entries(out.seen).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${n.toString().padStart(3)} ${k}`).join('\n'));
fs.writeFileSync('_checks/ray_grid_out.json',JSON.stringify(out,null,1));
await b.close();server.close();})();
