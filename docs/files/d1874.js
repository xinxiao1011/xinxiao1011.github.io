// 只显示下料机械手的白色夹爪 + 灰色部件（隐藏其他所有），拍近景
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const OUT=process.argv[2]||'_checks/solo_jaw.png';
const TX=parseFloat(process.argv[3]||'1.159'),TY=parseFloat(process.argv[4]||'2.05'),TZ=parseFloat(process.argv[5]||'2.07');
const DX=parseFloat(process.argv[6]||'0.5'),DY=parseFloat(process.argv[7]||'0.3'),DZ=parseFloat(process.argv[8]||'0.7');
(async()=>{await new Promise(r=>server.listen(9184,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:900});
await pg.goto('http://127.0.0.1:9184/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
await pg.evaluate((TX,TY,TZ,DX,DY,DZ)=>{
  const v=window.__twin,THREE=window.__THREE;
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  // 隐藏所有 mesh，只留「下料机械手」group
  const arm=v.scene.getObjectByName('下料机械手');
  const armMeshes=new Set();
  if(arm)arm.traverse(o=>{if(o.isMesh)armMeshes.add(o);});
  const hide=o=>{if(o.isMesh&&!armMeshes.has(o))o.visible=false;};
  v.root.traverse(hide);
  v.scene.traverse(hide);
  // 品红背景
  v.scene.background=new THREE.Color(0xff00ff);v.scene.fog=null;
  v.scene.updateMatrixWorld(true);
  const p=new THREE.Vector3(TX,TY,TZ);
  v.camera.position.set(p.x+DX,p.y+DY,p.z+DZ);
  v.controls.target.set(p.x,p.y,p.z);
  v.controls.update();v.camera.updateMatrixWorld(true);
},TX,TY,TZ,DX,DY,DZ);
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:path.join(ROOT,OUT)});
console.log('ok',OUT);await b.close();server.close();})();
