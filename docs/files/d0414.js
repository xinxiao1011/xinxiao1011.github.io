// 一次加载，多个 J1/J2 姿态各截一张，检查底座接缝是否随姿态裂开
// node baseposes.js OUTPREFIX  "az,el,dist"  "j1,j2; j1,j2; ..."
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const OUT=process.argv[2]||'_checks/bp';
const [AZ,EL,DIST]=(process.argv[3]||'0,10,1.2').split(',').map(Number);
const POSES=(process.argv[4]||'0,0;45,0;0,40;45,40').split(';').map(s=>s.split(',').map(Number));
const W=parseInt(process.env.W||'900'),H=parseInt(process.env.H||'900');
(async()=>{await new Promise(r=>server.listen(9187,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:W,height:H});
await pg.goto('http://127.0.0.1:9187/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
await pg.evaluate(()=>{const v=window.__twin;v.setAnimationPlaying(false);v.setAutoRotate(false);v.labelLayer.style.display='none';v.toggleLabels(false);document.querySelectorAll('.overlay,.hud,.toolbar,.card').forEach(e=>e.style.display='none');
 v.root.traverse(o=>{if(o.isMesh&&/柜体/.test(o.name))o.visible=false;});});
let i=0;
for(const [j1,j2] of POSES){
  const rep=await pg.evaluate(async(j1,j2,AZ,EL,DIST)=>{
    const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
    const g=n=>v.root.getObjectByName(n);
    g('RIG_J1').rotation.set(0,j1*Math.PI/180,0);
    g('RIG_J2').rotation.set(j2*Math.PI/180,0,0);
    g('RIG_J3').rotation.set(0,0,0);
    v.scene.updateMatrixWorld(true);
    const T=new THREE.Vector3();g('RIG_J1').getWorldPosition(T);T.y+=0.25;
    const az=AZ*Math.PI/180,el=EL*Math.PI/180;
    v.camera.position.set(T.x+DIST*Math.cos(el)*Math.sin(az),T.y+DIST*Math.sin(el),T.z+DIST*Math.cos(el)*Math.cos(az));
    v.controls.target.copy(T);v.controls.update();v.camera.updateMatrixWorld(true);
    return null;
  },j1,j2,AZ,EL,DIST);
  await new Promise(r=>setTimeout(r,450));
  const p=OUT+String(i).padStart(2,'0')+'.png';
  const rect=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];});
  await pg.screenshot({path:path.join(ROOT,p),clip:{x:rect[0],y:rect[1],width:rect[2],height:rect[3]}});
  console.log('shot',p,'J1='+j1,'J2='+j2);
  i++;
}
await b.close();server.close();})();
