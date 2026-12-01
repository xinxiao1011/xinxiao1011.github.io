/* 剖视显隐自检：给定相机位置，打印四组可见性 */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
 const pg=await b.newPage(); await pg.setViewport({width:1200,height:700});
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2000));
 const tests=[[16,9.6,16],[-14,9,-22],[27,15,33],[3.52,4.78,3.91],[0,6.5,26]];
 for(const p of tests){
  await pg.evaluate((p)=>{ const v=window.__twin,T=window.__THREE;
    v.controls.enabled=false; v.camera.position.set(p[0],p[1],p[2]);
    v.controls.target.set(0,4.4,0); v.camera.lookAt(new T.Vector3(0,4.4,0));
    v.camera.updateMatrixWorld(true); },p);
  await new Promise(r=>setTimeout(r,220));
  const o=await pg.evaluate(()=>{ const g=window.__twin.building.groups; const r={};
    for(const k of Object.keys(g)) r[k]=g[k].g.visible; return r; });
  console.log('cam',JSON.stringify(p),'→',JSON.stringify(o));
 }
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
