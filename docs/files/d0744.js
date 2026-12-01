// 直接对准 HMI_PANEL 拍特写（用 window.__THREE 操作页面实例）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const OUT=process.argv[2]||'_checks/hmi_panel_shot.png';
(async()=>{await new Promise(r=>server.listen(9197,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:800});
await pg.goto('http://127.0.0.1:9197/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const info=await pg.evaluate(()=>{
  const v=window.__twin,THREE=window.__THREE;
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay').forEach(e=>e.remove());
  const panel=v.scene.getObjectByName('HMI_PANEL');
  if(!panel)return {err:'no panel'};
  // 取面板世界中心 + 法线方向，相机沿法线后退
  panel.updateWorldMatrix(true,false);
  const c=new THREE.Vector3();panel.getWorldPosition(c);
  const n=new THREE.Vector3(0,0,1).applyQuaternion(panel.quaternion); // 面板局部+z即法线
  const camPos=c.clone().add(n.clone().multiplyScalar(0.45));
  camPos.y+=0.02;
  v.camera.fov=30;v.camera.updateProjectionMatrix();
  v.camera.position.copy(camPos);
  v.controls.target.copy(c);
  v.controls.update();v.camera.updateMatrixWorld(true);
  return {center:[+c.x.toFixed(3),+c.y.toFixed(3),+c.z.toFixed(3)],normal:[+n.x.toFixed(3),+n.y.toFixed(3),+n.z.toFixed(3)],cam:[+camPos.x.toFixed(3),+camPos.y.toFixed(3),+camPos.z.toFixed(3)]};
});
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:path.join(ROOT,OUT)});
console.log(JSON.stringify(info));console.log('saved',OUT);
await b.close();server.close();})();
