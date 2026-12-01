// 隔离显示固定台工装45 + 盒子，俯视/斜视确认盒子放入坑位不穿模
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const OUT=process.argv[2]||'_checks/fix_box.png';
const VIEW=process.argv[3]||'top'; // top | side | iso
(async()=>{await new Promise(r=>server.listen(9192,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1100,height:900});
await pg.goto('http://127.0.0.1:9192/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,600));
await pg.evaluate((VIEW)=>{
  const v=window.__twin,THREE=window.__THREE,a=v.flowAction;
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay').forEach(e=>e.remove());
  // 跑流程到 seg=14（放入固定台），盒子停在 FIX_POS
  a.trigger();
  let guard=0;while(a.active&&a.seg<14&&guard<4000){a.update(1/60);guard++;}
  a.active=false;v.scene.updateMatrixWorld(true);
  // 只显示 固定台工装45 + 盒子 FLOW_BOX
  const fix=v.root.getObjectByName('工作台_工装45');
  const keep=new Set();
  if(fix)fix.traverse(o=>{if(o.isMesh)keep.add(o);});
  if(a.box)a.box.traverse(o=>{if(o.isMesh)keep.add(o);});
  const hide=o=>{if(o.isMesh&&!keep.has(o))o.visible=false;};
  v.root.traverse(hide);v.scene.traverse(hide);
  for(const bt of (v.batches||[]))bt.visible=false;
  v.scene.background=new THREE.Color(0xff00ff);v.scene.fog=null;
  const c=new THREE.Vector3(0.416,2.0,0.122);
  v.camera.fov=35;v.camera.updateProjectionMatrix();
  if(VIEW==='top'){v.camera.position.set(c.x,c.y+0.5,c.z+0.01);}
  else if(VIEW==='side'){v.camera.position.set(c.x+0.45,c.y+0.08,c.z);}
  else{v.camera.position.set(c.x+0.4,c.y+0.28,c.z+0.4);}
  v.controls.target.copy(c);v.controls.update();v.camera.updateMatrixWorld(true);
},VIEW);
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:path.join(ROOT,OUT)});
console.log('saved',OUT);await b.close();server.close();})();
