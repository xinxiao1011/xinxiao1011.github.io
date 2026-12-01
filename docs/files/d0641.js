const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9292,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>{errs.push(e.message);console.log('[pageerror] '+e.message);});
 await pg.goto('http://127.0.0.1:9292/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1100);

 // ---------- 第一轮：跑完整流程 ----------
 const r1=await pg.evaluate(()=>{
   const v=window.__twin,fa=v.flowAction;
   fa.trigger(); let g=0; while(fa.active&&g<40000){fa.update(0.02);g++;}
   const f=n=>(+n).toFixed(4);
   const p=o=>o?o.position.toArray().map(f):null;
   return {state:fa.state(), steps:g,
     lidGroup:p(fa.lid), chipGroup:p(fa.chip),
     lidKids:fa.lid.children.length, chipKids:fa.chip.children.length,
     lidVisible:fa.lid.visible, chipVisible:fa.chip.visible,
     boxKids:fa.box.children.length,
     boxPos:p(fa.box), parts:v.stats.parts, tris:v.stats.triangles};
 });
 console.log('第一轮: '+JSON.stringify(r1));

 // 视觉：默认视角
 await pg.evaluate(()=>{const v=window.__twin; v.resetView&&v.resetView();});
 await wait(600); await pg.screenshot({path:ROOT+'/_f71_default.png'});

 // 近景：盒子（固定台）+ 盒盖（中间格）+ 芯片（最左格）同框
 await pg.evaluate(()=>{const v=window.__twin,cam=v.camera;
   cam.fov=26;cam.updateProjectionMatrix();cam.position.set(1.02,2.70,0.78);
   v.controls.target.set(0.44,2.02,0.02);v.controls.update();cam.lookAt(0.44,2.02,0.02);});
 await wait(450); await pg.screenshot({path:ROOT+'/_f71_seats.png'});

 // 近景：俯视三格
 await pg.evaluate(()=>{const v=window.__twin,cam=v.camera;
   cam.fov=17;cam.updateProjectionMatrix();cam.position.set(0.414,2.62,0.06);
   v.controls.target.set(0.414,2.010,-0.118);v.controls.update();cam.lookAt(0.414,2.010,-0.118);});
 await wait(450); await pg.screenshot({path:ROOT+'/_f71_cells.png'});

 // ---------- 复位 → 查原位 ----------
 const rst=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   fa.reset();
   v.scene.updateMatrixWorld(true);
   const f=n=>(+n).toFixed(4);
   const bb=o=>{const x=new T.Box3().setFromObject(o);return `y[${f(x.min.y)},${f(x.max.y)}]`;};
   return {boxKids:fa.box.children.length, lidVisible:fa.lid.visible, chipVisible:fa.chip.visible,
     lidParentIsBox:fa.boxLid.parent===fa.box,
     boxLidY:bb(fa.boxLid), chipBackOk:fa.stageChip.parent===v.root,
     chipY:bb(fa.stageChip), vac:fa.vac?fa.vac.position.toArray().map(f):null};
 });
 console.log('复位后: '+JSON.stringify(rst));

 // ---------- 第二轮：复位后再跑一遍（验残留/重复） ----------
 const r2=await pg.evaluate(()=>{
   const v=window.__twin,fa=v.flowAction;
   fa.trigger(); let g=0; while(fa.active&&g<40000){fa.update(0.02);g++;}
   const f=n=>(+n).toFixed(4);
   const p=o=>o?o.position.toArray().map(f):null;
   return {state:fa.state(), steps:g, lidGroup:p(fa.lid), chipGroup:p(fa.chip),
     lidKids:fa.lid.children.length, boxKids:fa.box.children.length};
 });
 console.log('第二轮: '+JSON.stringify(r2));
 await wait(500); await pg.screenshot({path:ROOT+'/_f71_cycle2.png'});

 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
