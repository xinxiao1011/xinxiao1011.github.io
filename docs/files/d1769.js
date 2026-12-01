/* 第145轮：外观精修后的定点出图（含入口近景） */
const puppeteer=require('puppeteer-core');
const OUT='tools/qa/_scratch/round145/';
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
 const pg=await b.newPage(); await pg.setViewport({width:1500,height:860});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2600));
 await pg.evaluate(()=>{
   document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e=>e.style.display='none');
   const s=document.getElementById('stage'); s.style.gridColumn='1 / -1'; s.style.gridRow='1 / -1';
   document.getElementById('app').style.gridTemplateColumns='1fr';
   window.dispatchEvent(new Event('resize'));
 });
 await new Promise(r=>setTimeout(r,800));
 const shots=[
  ['c_hero',   [27,15,33],   [0,4.6,-1.6], 42],
  ['c_hero2',  [-31,12,27],  [0,4.6,-1.8], 42],
  ['c_entry',  [10.5,2.2,13.5],[3.6,3.0,7.0], 40],
  ['c_cut',    [16,9.6,16],  [0,3.2,-1.0], 46],
  ['c_cut2',   [-17,9.0,14], [0,3.2,-1.0], 46],
  ['c_front',  [0,7.0,34],   [0,4.4,0],    38],
  ['c_side',   [34,7.0,1],   [0,4.4,0],    38],
  ['c_back',   [-14,9.0,-22], [0,4.4,-4.0], 44],
  ['c_roof',   [16,14,16],   [0,9.0,-1.0], 40],
 ];
 for(const [n,p,t,fov] of shots){
   await pg.evaluate((p,t,fov)=>{ const v=window.__twin,T=window.__THREE;
     v.controls.enabled=false; v.camera.up.set(0,1,0);
     v.camera.position.set(p[0],p[1],p[2]);
     v.camera.fov=fov; v.camera.updateProjectionMatrix();
     v.controls.target.set(t[0],t[1],t[2]);
     v.camera.lookAt(new T.Vector3(t[0],t[1],t[2])); v.camera.updateMatrixWorld(true); },p,t,fov);
   await new Promise(r=>setTimeout(r,650));
   await pg.screenshot({path:OUT+n+'.png'});
 }
 console.log('ERR', errs.join(' | ')||'none');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
