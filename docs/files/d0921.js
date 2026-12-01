// 只留指定零件并各涂一色：node paint.js OUT.png "az,el,dist,ty" name:hex ...
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const OUT=process.argv[2]||'_checks/paint.png';
const [AZ,EL,DIST,TY]=(process.argv[3]||'35,8,1.4,0.15').split(',').map(Number);
const SPEC=process.argv.slice(4).map(s=>{const [n,h]=s.split(':');return {n,h:parseInt(h,16)};});
const W=parseInt(process.env.W||'1200'),H=parseInt(process.env.H||'1100');
(async()=>{await new Promise(r=>server.listen(9192,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:W,height:H});
await pg.goto('http://127.0.0.1:9192/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const rep=await pg.evaluate(async(AZ,EL,DIST,TY,SPEC)=>{
  const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay,.hud,.toolbar,.card').forEach(e=>e.style.display='none');
  const keep=new Map();
  for(const s of SPEC){const o=v.root.getObjectByName(s.n);if(o)keep.set(o,s.h);else console.log('MISS',s.n);}
  v.root.traverse(o=>{if(o.isMesh)o.visible=false;});
  for(const [o,h] of keep){
    const paint=(m)=>{m.visible=true;const mat=new THREE.MeshStandardMaterial({color:h,roughness:0.55,metalness:0.1,side:THREE.DoubleSide});m.material=mat;m.renderOrder=3;};
    if(o.isMesh)paint(o);else o.traverse(c=>{if(c.isMesh)paint(c);});
  }
  v.scene.background=new THREE.Color(0xff00ff);v.scene.fog=null;
  const g=n=>v.root.getObjectByName(n);
  g('RIG_J1').quaternion.identity();g('RIG_J2').quaternion.identity();
  v.scene.updateMatrixWorld(true);
  const T=new THREE.Vector3();g('RIG_J1').getWorldPosition(T);T.y+=0.3+TY;
  const az=AZ*Math.PI/180,el=EL*Math.PI/180;
  v.camera.position.set(T.x+DIST*Math.cos(el)*Math.sin(az),T.y+DIST*Math.sin(el),T.z+DIST*Math.cos(el)*Math.cos(az));
  v.controls.target.copy(T);v.controls.update();v.camera.updateMatrixWorld(true);
  const r=v.renderer.domElement.getBoundingClientRect();
  return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];
},AZ,EL,DIST,TY||0,SPEC);
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:path.join(ROOT,OUT),clip:{x:rep[0],y:rep[1],width:rep[2],height:rep[3]}});
console.log('ok',OUT);
await b.close();server.close();})();
