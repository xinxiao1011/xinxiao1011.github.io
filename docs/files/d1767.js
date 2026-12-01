/* 第144轮交付图：主视图 / 俯视布局 / 立面 / UI 实景 */
const puppeteer=require('puppeteer-core');
const OUT='tools/qa/_scratch/round144/';
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
 const pg=await b.newPage(); await pg.setViewport({width:1500,height:860});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2600));
 await pg.screenshot({path:OUT+'u_full.png'});

 await pg.evaluate(()=>{
   document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e=>e.style.display='none');
   const s=document.getElementById('stage'); s.style.gridColumn='1 / -1'; s.style.gridRow='1 / -1';
   document.getElementById('app').style.gridTemplateColumns='1fr';
   window.dispatchEvent(new Event('resize'));
 });
 await new Promise(r=>setTimeout(r,800));

 const shots=[
  ['h_hero',   [5.2,4.6,6.2],  [-0.1,2.0,-0.5], 42],
  ['h_top',    [2.2,12.0,5.6], [0,1.2,0],       42],
  ['h_front',  [0.2,3.0,12.5], [0,2.1,-0.6],    40],
  ['h_detail', [2.4,2.2,2.2],  [2.4,2.4,-5.2],  40],
  ['h_bench',  [-0.4,2.2,0.6], [-3.0,1.8,-4.6], 42],
 ];
 for(const [n,p,t,fov] of shots){
   await pg.evaluate((p,t,fov)=>{ const v=window.__twin,T=window.__THREE;
     v.controls.enabled=false; v.camera.up.set(0,1,0);
     v.camera.position.set(p[0],p[1],p[2]);
     v.camera.fov=fov; v.camera.updateProjectionMatrix();
     v.controls.target.set(t[0],t[1],t[2]);
     v.camera.lookAt(new T.Vector3(t[0],t[1],t[2])); v.camera.updateMatrixWorld(true); },p,t,fov);
   await new Promise(r=>setTimeout(r,700));
   await pg.screenshot({path:OUT+n+'.png'});
 }
 console.log('ERR',errs.join(' | ')||'none');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
