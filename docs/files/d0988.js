const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const OUT=process.argv[2]||'_checks/pose.png';
const POSE=JSON.parse(process.argv[3]||'[0,0,0,0,0,0]');   // J1..J6 角度(deg)
const AZ=parseFloat(process.env.AZ||'25'), EL=parseFloat(process.env.EL||'12'), DIST=parseFloat(process.env.DIST||'2.6');
const W=parseInt(process.env.W||'1100'), H=parseInt(process.env.H||'1100');
(async()=>{await new Promise(r=>server.listen(9141,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:W,height:H});
await pg.goto('http://127.0.0.1:9141/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async(POSE,AZ,EL,DIST)=>{
  const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
  v.setAnimationPlaying(false);v.setAutoRotate(false);
  const g=n=>v.root.getObjectByName(n);
  const j1=g('RIG_J1'),j2=g('RIG_J2'),j3=g('RIG_J3'),j5=g('RIG_J5'),j4=g('RIG_J4'),j6=g('RIG_J6');
  j1.rotation.set(0,POSE[0]*Math.PI/180,0);
  j2.rotation.set(POSE[1]*Math.PI/180,0,0);
  j3.rotation.set(POSE[2]*Math.PI/180,0,0);
  j5.rotation.set(POSE[3]*Math.PI/180,0,0);
  j4.rotation.set(POSE[4]*Math.PI/180,0,0);
  j6.rotation.set(0,POSE[5]*Math.PI/180,0);
  v.scene.updateMatrixWorld(true);
  // 以肩部为靶心：RIG_J2 世界坐标
  const T=new THREE.Vector3();j2.getWorldPosition(T);
  const az=AZ*Math.PI/180,el=EL*Math.PI/180;
  v.camera.position.set(T.x+DIST*Math.cos(el)*Math.sin(az),T.y+DIST*Math.sin(el),T.z+DIST*Math.cos(el)*Math.cos(az));
  v.controls.target.copy(T);v.controls.update();
  // 关节间隙：回转座底面 vs 底座顶面
  const bb=(n)=>{const bb=new THREE.Box3().setFromObject(g(n));return [+bb.min.y.toFixed(3),+bb.max.y.toFixed(3)];};
  return {yoke:bb('机械臂_大臂02'),base:bb('工作台_工装04'),arm:bb('机械臂_大臂01')};
},POSE,AZ,EL,DIST);
console.log(JSON.stringify(out));
await new Promise(r=>setTimeout(r,500));
await pg.screenshot({path:path.join(ROOT,OUT)});
await b.close();server.close();})();
