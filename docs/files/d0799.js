const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9289,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9289/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1000);
 const info=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   fa.trigger(); let g=0; while(fa.active&&g<40000){fa.update(0.02);g++;}
   // 隔离：只保留 工装45 / 台面01 / 盒盖 / 芯片 / 盒子
   const keep=new Set(['工作台_工装45','工作台_台面01']);
   const keepObj=new Set([fa.lid,fa.chip,fa.box]);
   v.scene.children.forEach(c=>{
     if(keepObj.has(c)){c.visible=true;return;}
     if(keep.has(c.name)){c.visible=true;return;}
     c.visible=false;
   });
   // 盒盖/芯片染色，便于辨认
   fa.lid.traverse(o=>{if(o.isMesh)o.material=new T.MeshStandardMaterial({color:0xff5a3c,roughness:.5});});
   fa.chip.traverse(o=>{if(o.isMesh)o.material=new T.MeshStandardMaterial({color:0x2dd4bf,roughness:.5});});
   fa.box.traverse(o=>{if(o.isMesh)o.material=new T.MeshStandardMaterial({color:0x93b4d5,roughness:.6});});
   const c=v.controls; if(c){c.minDistance=0.01;c.maxDistance=200;c.enableDamping=false;}
   const f=n=>(+n).toFixed(4);
   return {lid:fa.lid.position.toArray().map(f), chip:fa.chip.position.toArray().map(f)};
 });
 console.log('落位: '+JSON.stringify(info));
 const shots=[
   ['_iso_top.png',[0.45,2.70,-0.02],[0.44,2.012,-0.115],26],
   ['_iso_persp.png',[0.95,2.42,0.42],[0.44,2.015,-0.10],28],
 ];
 for(const [n,p,t,fv] of shots){
   await pg.evaluate((p,t,fv)=>{const v=window.__twin,cam=v.camera;
     cam.fov=fv;cam.updateProjectionMatrix();cam.position.set(p[0],p[1],p[2]);
     v.controls.target.set(t[0],t[1],t[2]);v.controls.update();cam.lookAt(t[0],t[1],t[2]);
     cam.updateMatrixWorld(true);},p,t,fv);
   await wait(400);
   await pg.screenshot({path:ROOT+'/'+n});
 }
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
