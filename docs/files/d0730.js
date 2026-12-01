// 模拟点击 HMI 面板"启动"按钮，验证触发流程
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9202,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:900});
await pg.goto('http://127.0.0.1:9202/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
// 用程序方式直接调 triggerHmiBtn 验证按钮映射，再模拟真实射线拾取
const out=await pg.evaluate(()=>{
  const v=window.__twin,THREE=window.__THREE;const L=[];
  // 1. 验证按钮 mesh 可被射线命中
  const panel=v.scene.getObjectByName('HMI_PANEL');
  // 找启动按钮世界中心
  const startBtn=v._hmiBtns.find(m=>m.userData.hmiBtn==='start' && m.geometry.type==='CylinderGeometry');
  if(startBtn){
    const c=new THREE.Vector3();startBtn.getWorldPosition(c);
    L.push(`startBtn worldPos=(${c.x.toFixed(3)},${c.y.toFixed(3)},${c.z.toFixed(3)})`);
    // 射线从相机指向按钮
    const dir=c.clone().sub(v.camera.position).normalize();
    const ray=new THREE.Raycaster(v.camera.position,dir,0,100);
    const hits=ray.intersectObjects(v.meshes,false);
    const hitBtn=hits.find(h=>h.object.userData && h.object.userData.hmiBtn);
    L.push(`ray hit hmiBtn=${hitBtn? hitBtn.object.userData.hmiBtn : 'NONE'} (total hits=${hits.length})`);
    if(hitBtn && hitBtn.object.userData.hmiBtn!=='start') L.push('  !! 命中的不是 start，而是 '+hitBtn.object.userData.hmiBtn);
  }
  // 2. 验证 trigger 能被调用
  const before=v.flowAction.active;
  v.flowAction.trigger();
  const after=v.flowAction.active;
  L.push(`trigger before=${before} after=${after}`);
  if(after){ v.flowAction.stop(); }
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
