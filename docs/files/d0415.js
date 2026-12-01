// 底座多方位近景：node baseshots.js PREFIX "az,el,dist; ..."
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const PRE=process.argv[2]||'_checks/bs';
const VIEWS=(process.argv[3]||'0,10,1.35;35,10,1.35;90,10,1.35;180,10,1.35').split(';').map(s=>s.split(',').map(Number));
const J1=parseFloat(process.env.J1||'0');
const W=parseInt(process.env.W||'820'),H=parseInt(process.env.H||'820');
(async()=>{await new Promise(r=>server.listen(9197,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:W,height:H});
await pg.goto('http://127.0.0.1:9197/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
await pg.evaluate((J1)=>{const v=window.__twin;v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay,.hud,.toolbar,.card').forEach(e=>e.style.display='none');
  v.root.traverse(o=>{if(o.isMesh&&/柜体/.test(o.name))o.visible=false;});
  v.root.getObjectByName('RIG_J1').rotation.set(0,J1*Math.PI/180,0);
  v.root.getObjectByName('RIG_J2').rotation.set(0,0,0);
  v.scene.updateMatrixWorld(true);},J1);
const rect=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return {x:Math.round(r.left),y:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height)};});
let i=0;
for(const [az,el,D] of VIEWS){
  await pg.evaluate(async(az,el,D)=>{
    const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
    const T=new THREE.Vector3();v.root.getObjectByName('RIG_J1').getWorldPosition(T);T.y+=0.42;
    const a=az*Math.PI/180,e=el*Math.PI/180;
    v.camera.position.set(T.x+D*Math.cos(e)*Math.sin(a),T.y+D*Math.sin(e),T.z+D*Math.cos(e)*Math.cos(a));
    v.controls.target.copy(T);v.controls.update();v.camera.updateMatrixWorld(true);
  },az,el,D);
  await new Promise(r=>setTimeout(r,400));
  const p=PRE+String(i).padStart(2,'0')+'.png';
  await pg.screenshot({path:path.join(ROOT,p),clip:rect});
  console.log('shot',p,'az='+az);
  i++;
}
await b.close();server.close();})();
