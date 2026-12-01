// 机位同 isolate(工装01 侧视)，对指定画布像素做射线，输出世界坐标与部件名
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const PTS=JSON.parse(process.argv[2]||'[[183,380],[175,460],[183,420]]');
(async()=>{await new Promise(r=>server.listen(9212,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:900});
await pg.goto('http://127.0.0.1:9212/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async(PTS)=>{
  const THREE=await import('/lib/three.module.min.js');
  const v=window.__twin;v.setAutoRotate(false);
  const o=v.scene.getObjectByName('工作台_工装01');
  const bb=new THREE.Box3().setFromObject(o);
  const t=bb.getCenter(new THREE.Vector3());
  const dir=new THREE.Vector3(0.95,0.1,0.3).normalize();
  v.controls.minDistance=0.001;v.controls.maxDistance=1e4;
  v.camera.position.copy(t.clone().addScaledVector(dir,1.1));
  v.controls.target.copy(t);v.camera.updateProjectionMatrix();v.controls.update();
  v.camera.updateMatrixWorld(true);v.scene.updateMatrixWorld(true);
  v.scene.traverse(x=>{if(!x.isMesh)return; x.visible=!/^BATCH_/.test(x.name);});
  v.scene.updateMatrixWorld(true);
  const meshes=[];v.scene.traverse(x=>{if(x.isMesh&&x.visible)meshes.push(x);});
  const W=346,H=720; // renderer clip
  const ray=new THREE.Raycaster();
  const res=PTS.map(([px,py])=>{
    const ndc=new THREE.Vector2(px/W*2-1,-(py/H*2-1));
    ray.setFromCamera(ndc,v.camera);
    const h=ray.intersectObjects(meshes,false)[0];
    return {px,py,name:h?h.object.name:'-',world:h?h.point.toArray().map(q=>+q.toFixed(4)):null};
  });
  return {bb:[bb.min.toArray(),bb.max.toArray()],res};
},PTS);
console.log('bbox',JSON.stringify(out.bb));
out.res.forEach(r=>console.log(`px(${r.px},${r.py}) ${r.name} world=${r.world?r.world.join(','):'null'}`));
await b.close();server.close();})();
