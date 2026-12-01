// 剖切视图：沿 z 平面切掉前半，用颜色区分底座/回转座/大臂，看真实断面
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const OUT=process.argv[2]||'_checks/sec.png';
const AXIS=process.env.AXIS||'z';          // 切割轴
const W=parseInt(process.env.W||'1100'),H=parseInt(process.env.H||'1100');
(async()=>{await new Promise(r=>server.listen(9196,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:W,height:H});
await pg.goto('http://127.0.0.1:9196/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const rep=await pg.evaluate(async(AXIS)=>{
  const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
  v.setAnimationPlaying(false);v.setAutoRotate(false);v.toggleLabels(false);
  document.querySelectorAll('.overlay,.hud,.toolbar,.card').forEach(e=>e.style.display='none');
  // 只看三件，各涂色
  const keep={'工作台_工装04':0xff2020,'机械臂_大臂02':0x20c020,'机械臂_大臂01':0x2060ff};
  v.root.traverse(o=>{if(o.isMesh)o.visible=false;});
  for(const n in keep){
    const o=v.root.getObjectByName(n); if(!o) continue;
    const paint=m=>{m.visible=true;m.material=new THREE.MeshStandardMaterial({color:keep[n],roughness:0.6,metalness:0,side:THREE.DoubleSide});m.renderOrder=3;};
    if(o.isMesh)paint(o);else o.traverse(c=>{if(c.isMesh)paint(c);});
  }
  const nk=v.scene.getObjectByName('NECK_FIX');
  if(nk&&!window.__noNeck){nk.visible=true;nk.material=new THREE.MeshStandardMaterial({color:0xffcc00,roughness:0.6,metalness:0,side:THREE.DoubleSide});}
  const cx=-0.432,cz=-0.437;
  const plane=new THREE.Plane(AXIS==='z'?new THREE.Vector3(0,0,-1):new THREE.Vector3(-1,0,0), AXIS==='z'?cz:cx);
  v.renderer.localClippingEnabled=true;
  v.root.traverse(o=>{if(o.isMesh){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{m.clippingPlanes=[plane];m.clipShadows=true;m.needsUpdate=true;});}});
  v.scene.background=new THREE.Color(0x101820);v.scene.fog=null;
  const T=new THREE.Vector3(cx,2.2,cz);
  v.camera.position.set(cx+0.15,2.28,cz+1.30);
  v.controls.target.copy(T);v.controls.update();v.camera.updateMatrixWorld(true);
  const r=v.renderer.domElement.getBoundingClientRect();
  return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];
},AXIS);
await new Promise(r=>setTimeout(r,500));
await pg.screenshot({path:path.join(ROOT,OUT),clip:{x:rep[0],y:rep[1],width:rep[2],height:rep[3]}});
console.log('ok',OUT);
await b.close();server.close();})();
