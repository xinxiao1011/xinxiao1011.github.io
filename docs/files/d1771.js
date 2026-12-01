/* 第145轮交付图：关掉剖视看完整站房 + 入口近景；再开剖视出剖面 */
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
   window.__twin.building.state.cutaway = false;       // 完整房子
 });
 await new Promise(r=>setTimeout(r,700));
 const take=async(n,p,t,fov)=>{
   await pg.evaluate((p,t,fov)=>{ const v=window.__twin,T=window.__THREE;
     v.controls.enabled=false; v.camera.up.set(0,1,0);
     v.camera.position.set(p[0],p[1],p[2]);
     v.camera.fov=fov; v.camera.updateProjectionMatrix();
     v.controls.target.set(t[0],t[1],t[2]);
     v.camera.lookAt(new T.Vector3(t[0],t[1],t[2])); v.camera.updateMatrixWorld(true); },p,t,fov);
   await new Promise(r=>setTimeout(r,650));
   await pg.screenshot({path:OUT+n+'.png'});
 };
 await take('d_full',   [23.5,11.5,28], [0,4.4,-1.2], 44);
 await take('d_full2',  [-24,10.5,26],  [0,4.4,-1.6], 44);
 await take('d_street', [1.5,1.9,29],   [0,4.2,2.0],  30);
 await take('d_entry',  [10.6,3.4,15.2],[4.3,4.4,7.4],38);
 await take('d_corner', [13.5,4.6,12.5],[4.2,3.9,7.2],40);

 await pg.evaluate(()=>{ window.__twin.building.state.cutaway = true; });
 await new Promise(r=>setTimeout(r,300));
 await take('d_sect',   [17,9.2,17],    [0,3.2,-1.0], 46);
 await take('d_sect2',  [-18,8.6,15],   [0,3.2,-1.0], 46);
 console.log('ERR', errs.join(' | ')||'none');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
