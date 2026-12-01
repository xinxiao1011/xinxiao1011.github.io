// 广角拍 HMI 控制台及周边，理解"按钮左边"的空间关系
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9214,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:900});
await pg.goto('http://127.0.0.1:9214/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
await pg.evaluate(()=>{
  const v=window.__twin,THREE=window.__THREE;
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay').forEach(e=>e.remove());
  // 从侧面看 HMI 控制台（从 +z 方向，看斜面的"正面"）
  const target=new THREE.Vector3(1.1,2.0,-2.0);
  v.controls.target.copy(target);
  v.camera.position.set(1.1, 2.2, -1.2); // 从 +z 看过来
  v.controls.update();v.camera.updateMatrixWorld(true);
});
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:path.join(ROOT,process.argv[2]||'_checks/hmi_wide.png')});
console.log('saved');
await b.close();server.close();})();
