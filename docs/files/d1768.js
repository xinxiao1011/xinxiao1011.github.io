/* 第145轮：站房出图（默认机位 + 外观 + 剖面） */
const puppeteer=require('puppeteer-core');
const OUT='tools/qa/_scratch/round145/';
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
 const pg=await b.newPage(); await pg.setViewport({width:1500,height:860});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 pg.on('console',m=>{ const t=m.text(); if(/Twin\]/.test(t)) console.log('LOG:',t); });
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,3000));
 await pg.screenshot({path:OUT+'b_default.png'});

 await pg.evaluate(()=>{
   document.querySelectorAll('.topbar,.panel,.toolbar,.hud,.card-info,.vp,.lb-layer').forEach(e=>e.style.display='none');
   const s=document.getElementById('stage'); s.style.gridColumn='1 / -1'; s.style.gridRow='1 / -1';
   document.getElementById('app').style.gridTemplateColumns='1fr';
   window.dispatchEvent(new Event('resize'));
 });
 await new Promise(r=>setTimeout(r,800));

 const shots=[
  ['b_hero',   [26,15,32],   [0,4.6,-1.6], 42],   // 远处：完整一栋房子
  ['b_hero2',  [-30,12,28],  [0,4.6,-1.8], 42],
  ['b_front',  [0,6.5,26],   [0,4.4,0],    40],   // 正立面
  ['b_side',   [26,7.5,2],   [0,4.4,0],    40],   // 右侧立面
  ['b_cut',    [17,8.5,17],  [0,3.6,-0.8], 46],   // 中距：剖面（近侧墙被剖掉）
  ['b_cut2',   [-18,7.0,15], [0,3.4,-1.0], 46],
  ['b_in',     [9.2,4.6,9.8],[-1.0,2.6,-1.0],52], // 环廊里看实验室
  ['b_top',    [4,26,12],    [0,1.0,-1.0], 44],
  ['b_roof',   [18,13,18],   [0,9.0,-1.0], 40],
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
 const info=await pg.evaluate(()=>{ const v=window.__twin;
   const r=v.renderer.info.render;
   return { meshes:v.building.meshes.length, calls:r.calls, tris:r.triangles,
            groups:Object.keys(v.building.groups) }; });
 console.log('BLD', JSON.stringify(info));
 console.log('ERR', errs.join(' | ')||'none');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
