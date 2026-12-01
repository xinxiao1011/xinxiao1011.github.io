// 从操作者视角（法线正前方较远处）拍完整 HMI 斜面 + 面板，确认面板填满斜面
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9190,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1100,height:850});
await pg.goto('http://127.0.0.1:9190/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const info=await pg.evaluate(()=>{
  const v=window.__twin,THREE=window.__THREE;
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay').forEach(e=>e.remove());
  const panel=v.scene.getObjectByName('HMI_PANEL');
  const c=new THREE.Vector3();panel.getWorldPosition(c);
  const n=new THREE.Vector3(0,0,1).applyQuaternion(panel.quaternion);
  const camPos=c.clone().add(n.clone().multiplyScalar(1.6)).add(new THREE.Vector3(0,0.3,0));
  v.camera.fov=45;v.camera.updateProjectionMatrix();
  v.camera.position.copy(camPos);v.controls.target.copy(c);v.controls.update();v.camera.updateMatrixWorld(true);
  // 面板世界包围盒
  const bb=new THREE.Box3().setFromObject(panel);
  return {size:[+(bb.max.x-bb.min.x).toFixed(3),+(bb.max.y-bb.min.y).toFixed(3),+(bb.max.z-bb.min.z).toFixed(3)]};
});
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:path.join(ROOT,process.argv[2]||'_checks/hmi_full.png')});
console.log(JSON.stringify(info));console.log('saved');
await b.close();server.close();})();
