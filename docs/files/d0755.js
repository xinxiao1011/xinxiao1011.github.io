// 模拟用户视角：默认相机下，HMI 控制台区域
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9207,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1100,height:850});
await pg.goto('http://127.0.0.1:9207/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
// 获取默认相机位置，然后微调对准 HMI 控制台
const info=await pg.evaluate(()=>{
  const v=window.__twin,THREE=window.__THREE;
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay').forEach(e=>e.remove());
  const cam=v.camera.position.clone();
  const target=v.controls.target.clone();
  return {cam:[cam.x,cam.y,cam.z],target:[target.x,target.y,target.z]};
});
// 让相机对准 HMI 控制台（工装71 中心 1.096,1.935,-2.034），保持默认方位
await pg.evaluate(()=>{
  const v=window.__twin;
  v.controls.target.set(1.1,1.9,-2.0);
  v.controls.update();
});
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:path.join(ROOT,process.argv[2]||'_checks/hmi_userview.png')});
console.log(JSON.stringify(info));
await b.close();server.close();})();
