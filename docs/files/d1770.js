/* 第145轮：真实 UI 截图（含工具条与面板） */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
 const pg=await b.newPage(); await pg.setViewport({width:1600,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2600));
 await pg.screenshot({path:'tools/qa/_scratch/round145/u_default.png'});
 /* 拉远，看整栋房子（UI 里） */
 await pg.evaluate(()=>{ const v=window.__twin,T=window.__THREE;
   v.controls.enabled=false; v.camera.up.set(0,1,0);
   v.camera.position.set(27,15,33); v.camera.fov=42; v.camera.updateProjectionMatrix();
   v.controls.target.set(0,4.6,-1.6); v.camera.lookAt(new T.Vector3(0,4.6,-1.6));
   v.camera.updateMatrixWorld(true); });
 await new Promise(r=>setTimeout(r,900));
 await pg.screenshot({path:'tools/qa/_scratch/round145/u_hero.png'});
 const tb=await pg.evaluate(()=>{ const els=[...document.querySelectorAll('.toolbar .tbtn')];
   const r=document.querySelector('.toolbar').getBoundingClientRect();
   return {n:els.length, labels:els.map(e=>e.textContent.trim()), box:[Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)],
     wrap: els.some(e=>{ const b=e.getBoundingClientRect(); return b.top > r.top + r.height - 4; })}; });
 console.log('TOOLBAR', JSON.stringify(tb));
 console.log('ERR', errs.join(' | ')||'none');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
