// 底座接缝：固定机位、不同 J1 角度各一张，确认颈座跟着回转座一起转
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const W=900,H=900;
(async()=>{await new Promise(r=>server.listen(9198,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:W,height:H});
await pg.goto('http://127.0.0.1:9198/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
console.log('NECK',JSON.stringify(await pg.evaluate(()=>window.__twin.neckInfo||null)));
await pg.evaluate(()=>{const v=window.__twin;v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay,.hud,.toolbar,.card').forEach(e=>e.style.display='none');
  v.root.traverse(o=>{if(o.isMesh&&/柜体/.test(o.name))o.visible=false;});});
const rect=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return {x:Math.round(r.left),y:Math.round(r.top),width:Math.round(r.width),height:Math.round(r.height)};});
let i=0;
const CX=-0.4318, CZ=-0.4373, TOP=2.2173;
// 方位：正面(+z)、左前(-x)、右前(+x)、正侧(-z)
const DIRS=[[0,1,0],[-0.8,0.75,0],[0.8,0.75,0],[0,0,-1]];
for(const j1 of [0,45,110,200]){
  for(const d of DIRS){
    await pg.evaluate(async(j1,d)=>{
      const v=window.__twin;
      v.root.getObjectByName('RIG_J1').rotation.set(0,j1*Math.PI/180,0);
      v.root.getObjectByName('RIG_J2').rotation.set(0.18,0,0);
      v.scene.updateMatrixWorld(true);
      const CX=-0.4318, CZ=-0.4373, TOP=2.2173;
      const D=2.05;
      v.camera.position.set(CX+d[0]*D*0.6, TOP+0.62, CZ+d[2]*D);
      v.controls.target.set(CX,TOP-0.05,CZ);
      v.camera.updateProjectionMatrix();v.controls.update();v.camera.updateMatrixWorld(true);
    },j1,d);
    await new Promise(r=>setTimeout(r,380));
    const p='_checks/nk'+String(i).padStart(2,'0')+'.png';
    await pg.screenshot({path:path.join(ROOT,p),clip:rect});
    console.log('shot',p,'J1='+j1,'dir='+d.join(','));i++;
  }
}
await b.close();server.close();})();
