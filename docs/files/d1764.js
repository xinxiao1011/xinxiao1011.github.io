/* 真实 UI 截图（含标签层），确认光幕与标签不打架 */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
 const pg=await b.newPage(); await pg.setViewport({width:1600,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,2500));
 await pg.screenshot({path:'tools/qa/_scratch/round143/ui_default.png'});
 /* 拉近看四角 */
 await pg.evaluate(()=>{ const v=window.__twin,T=window.__THREE;
   v.controls.enabled=false; v.camera.up.set(0,1,0);
   v.camera.position.set(2.9,3.95,3.5); v.camera.lookAt(new T.Vector3(0.9,3.05,1.0));
   v.camera.fov=32; v.camera.updateProjectionMatrix(); v.controls.target.set(0.9,3.05,1.0); v.camera.updateMatrixWorld(true); });
 await new Promise(r=>setTimeout(r,900));
 await pg.screenshot({path:'tools/qa/_scratch/round143/ui_corner.png'});
 /* 标签统计 */
 const lab=await pg.evaluate(()=>{ const els=[...document.querySelectorAll('[class*=label],[class*=tag]')].filter(e=>e.offsetParent);
   return { n:els.length, lc:els.filter(e=>/安全光幕/.test(e.textContent)).map(e=>e.textContent.trim().slice(0,24)) }; });
 console.log('标签数',lab.n,' 光幕标签',JSON.stringify(lab.lc));
 console.log('页面错误：'+(errs.length?errs.join(' | '):'无'));
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
