/* 第144轮：实验室场景出图（默认机位 + 四机位巡视） */
const puppeteer=require('puppeteer-core');
const OUT='tools/qa/_scratch/round144/';
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
 const pg=await b.newPage(); await pg.setViewport({width:1600,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 pg.on('console',m=>{ if(/Twin\]/.test(m.text())) console.log('LOG:',m.text()); });
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,3000));
 await pg.screenshot({path:OUT+'s_default.png'});

 const shots=[
  ['s_wide',   [7.2,6.4,9.2],  [0,1.9,-0.4], 48],
  ['s_left',   [-6.4,5.2,6.2], [0,2.0,-0.6], 48],
  ['s_back',   [-3.0,5.6,-9.4],[0,2.0,-1.2], 48],
  ['s_front',  [0.6,3.2,10.4], [0,2.2,0],    44],
  ['s_room',   [8.6,3.0,8.6],  [0,2.2,-0.6], 52],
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
   return { lab: !!v.lab, meshes: v.lab?v.lab.meshes.length:0,
            tris: v.lab?v.lab.meshes.reduce((a,m)=>a+(m.geometry.index?m.geometry.index.count/3:m.geometry.attributes.position.count/3),0):0 }; });
 console.log('LAB', JSON.stringify(info));
 console.log('ERR', errs.join(' | ')||'none');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
