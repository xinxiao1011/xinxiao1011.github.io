const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(9299,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>{errs.push(e.message);console.log('[pageerror] '+e.message);});
 await pg.goto('http://127.0.0.1:9299/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await new Promise(r=>setTimeout(r,1200));
 // 1) 运行中的 HMI 面板（两行状态）
 await pg.evaluate(()=>{const fa=window.__twin.flowAction; fa.trigger();
   let g=0; while(fa.active&&g<20000){ if(fa.stage===1&&fa.seg===12)break; fa.update(0.02); g++; }
   const v=window.__twin, cam=v.camera;
   cam.fov=13; cam.updateProjectionMatrix(); cam.position.set(1.90,2.30,-1.75);
   v.controls.target.set(1.168,2.056,-2.029); v.controls.update(); cam.lookAt(1.168,2.056,-2.029);
   fa.active=false;});
 await new Promise(r=>setTimeout(r,400));
 await pg.screenshot({path:ROOT+'/_f71_hmi_run.png'});

 // 2) 跑完整流程（真实 dt 步进模拟），恢复默认视角看完成态
 const done=await pg.evaluate(()=>{
   const fa=window.__twin.flowAction; if(fa.active)fa.stop(); fa.trigger();
   let g=0; while(fa.active&&g<30000){ fa.update(0.02); g++; }
   const v=window.__twin;
   v.resetView && v.resetView();
   return {state: fa.state(), steps:g};
 });
 console.log('全流程完成: '+JSON.stringify(done));

 // 3) 完成态：默认视角 + 盖子台近景
 await new Promise(r=>setTimeout(r,600));
 await pg.screenshot({path:ROOT+'/_f71_default.png'});
 await pg.evaluate(()=>{const v=window.__twin,cam=v.camera;
   cam.fov=26; cam.updateProjectionMatrix(); cam.position.set(1.42,2.86,0.92);
   v.controls.target.set(0.42,2.02,-0.06); v.controls.update(); cam.lookAt(0.42,2.02,-0.06);});
 await new Promise(r=>setTimeout(r,450));
 await pg.screenshot({path:ROOT+'/_f71_seats.png'});

 // 4) 统计
 const stats=await pg.evaluate(()=>{
   const v=window.__twin, T=window.__THREE;
   const f=x=>(+x).toFixed(4);
   const bb=o=>{const b=new T.Box3().setFromObject(o); return '['+f(b.min.y)+'~'+f(b.max.y)+']';};
   const fa=v.flowAction;
   return {parts:v.stats.parts, tris:v.stats.triangles, fps:v.fps,
     box:bb(fa.box), lid:bb(fa.lid), chip:bb(fa.chip), vac:bb(fa.vac),
     labels:(v.labels||[]).length};
 });
 console.log('统计: '+JSON.stringify(stats));
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
