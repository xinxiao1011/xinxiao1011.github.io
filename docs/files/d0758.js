// 拉近拍 HMI 控制台全景，明确看两个斜面 + 面板 + 旋钮
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9209,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:900});
await pg.goto('http://127.0.0.1:9209/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
await pg.evaluate(()=>{
  const v=window.__twin,THREE=window.__THREE;
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay').forEach(e=>e.remove());
  // 相机对准 HMI 控制台，从默认方位拉近
  const target=new THREE.Vector3(1.1,1.9,-2.0);
  v.controls.target.copy(target);
  const dir=new THREE.Vector3(4.06,5.13,5.11).sub(target).normalize();
  v.camera.position.copy(target.clone().add(dir.multiplyScalar(2.2)));
  v.controls.update();v.camera.updateMatrixWorld(true);
});
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:path.join(ROOT,process.argv[2]||'_checks/hmi_zoom_all.png')});
console.log('saved');
await b.close();server.close();})();
