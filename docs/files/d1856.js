const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(9298,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>{errs.push(e.message);console.log('[pageerror] '+e.message);});
 await pg.goto('http://127.0.0.1:9298/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await new Promise(r=>setTimeout(r,1200));

 // A) 流程二运行中：把镜头正对 HMI 斜面，让整块面板入画
 await pg.evaluate(()=>{
   const fa=window.__twin.flowAction; fa.trigger();
   let g=0; while(fa.active&&g<20000){ if(fa.stage===1&&fa.seg===12)break; fa.update(0.02); g++; }
   const v=window.__twin, T=window.__THREE, cam=v.camera, gp=v.hmiPanel;
   const p=new T.Vector3().setFromMatrixPosition(gp.matrixWorld);
   const n=new T.Vector3(0.8310,0.5562,0).normalize();
   cam.fov=30; cam.updateProjectionMatrix();
   cam.position.copy(p).addScaledVector(n,1.34);
   v.controls.target.copy(p); v.controls.update(); cam.lookAt(p);
   fa.active=false;
 });
 await new Promise(r=>setTimeout(r,420));
 await pg.screenshot({path:ROOT+'/_f71_hmi_run.png'});

 // B) 跑完整流程
 const done=await pg.evaluate(()=>{
   const fa=window.__twin.flowAction; if(fa.active)fa.stop(); fa.trigger();
   let g=0; while(fa.active&&g<30000){ fa.update(0.02); g++; }
   const v=window.__twin; v.resetView && v.resetView();
   return {state:fa.state(), steps:g};
 });
 console.log('全流程完成: '+JSON.stringify(done));
 await new Promise(r=>setTimeout(r,600));
 await pg.screenshot({path:ROOT+'/_f71_default.png'});

 // C) 盖子台俯视近景：看盒盖在中间格、芯片在最左格
 await pg.evaluate(()=>{const v=window.__twin,cam=v.camera;
   cam.fov=24; cam.updateProjectionMatrix(); cam.position.set(0.412,3.02,0.30);
   v.controls.target.set(0.412,2.010,-0.145); v.controls.update(); cam.lookAt(0.412,2.010,-0.145);});
 await new Promise(r=>setTimeout(r,450));
 await pg.screenshot({path:ROOT+'/_f71_seats.png'});

 // D) 传送带识别位 + 取芯片段（流程二 15/27 附近）斜视
 await pg.evaluate(()=>{
   const fa=window.__twin.flowAction; fa.stop(); fa.trigger();
   let g=0; while(fa.active&&g<20000){ if(fa.stage===1&&fa.seg===15)break; fa.update(0.02); g++; }
   const v=window.__twin,cam=v.camera;
   cam.fov=34; cam.updateProjectionMatrix(); cam.position.set(2.05,3.28,0.42);
   v.controls.target.set(0.95,2.06,0.70); v.controls.update(); cam.lookAt(0.95,2.06,0.70);
   fa.active=false;
 });
 await new Promise(r=>setTimeout(r,420));
 await pg.screenshot({path:ROOT+'/_f71_belt.png'});

 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
