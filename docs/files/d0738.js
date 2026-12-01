// 只渲染 3D 画布区域（隐藏所有 HTML UI），隔离拍 HMI 面板
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9199,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:900});
await pg.goto('http://127.0.0.1:9199/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const info=await pg.evaluate(()=>{
  const v=window.__twin,THREE=window.__THREE;
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  // 隐藏所有 HTML 覆盖层（保留 canvas）
  const cvs=v.renderer.domElement;
  document.querySelectorAll('body > *').forEach(e=>{ if(e!==cvs && e.tagName!=='SCRIPT' && e.tagName!=='STYLE' && !e.contains(cvs)){ e.style.display='none'; } });
  const panel=v.scene.getObjectByName('HMI_PANEL');
  const keep=new Set();
  if(panel)panel.traverse(o=>{if(o.isMesh)keep.add(o);});
  const hide=o=>{if(o.isMesh&&!keep.has(o))o.visible=false;};
  v.root.traverse(hide);v.scene.traverse(hide);
  for(const bt of (v.batches||[]))bt.visible=false;
  v.scene.background=new THREE.Color(0xff00ff);v.scene.fog=null;
  const c=new THREE.Vector3();panel.getWorldPosition(c);
  const n=new THREE.Vector3(0,0,1).applyQuaternion(panel.quaternion);
  const camPos=c.clone().add(n.clone().multiplyScalar(0.55));
  v.camera.fov=42;v.camera.updateProjectionMatrix();
  v.camera.position.copy(camPos);v.controls.target.copy(c);v.controls.update();v.camera.updateMatrixWorld(true);
  // 返回 canvas 屏幕位置用于 clip
  const r=cvs.getBoundingClientRect();
  return {c:[+c.x.toFixed(3),+c.y.toFixed(3),+c.z.toFixed(3)],clip:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]};
});
await new Promise(r=>setTimeout(r,400));
const r=await pg.evaluate(()=>{const c=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(c.left),Math.round(c.top),Math.round(c.width),Math.round(c.height)];});
await pg.screenshot({path:path.join(ROOT,process.argv[2]||'_checks/hmi_isolate2.png'),clip:{x:r[0],y:r[1],width:r[2],height:r[3]}});
console.log(JSON.stringify(info));console.log('saved');
await b.close();server.close();})();
