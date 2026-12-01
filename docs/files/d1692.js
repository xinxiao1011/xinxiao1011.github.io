// 第 107 轮：两处坑位现状出图（俯视 + 斜视 + 剖切）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const OUT=path.join(ROOT,'_checks');
const TAG=process.argv[2]||'_t107';
(async()=>{
 await new Promise(r=>server.listen(9371,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1000,height:820});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9371/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(600);
 await pg.evaluate(()=>{
   const st=document.createElement('style');
   st.textContent='#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
   document.head.appendChild(st);
   const s=document.getElementById('stage');
   s.style.position='fixed'; s.style.left='0'; s.style.top='0'; s.style.width='1000px'; s.style.height='820px'; s.style.zIndex='1';
   const v=window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
   try{ v.scene.traverse(o=>{ if(o.isCSS2DObject) o.visible=false; }); }catch(e){}
   document.querySelectorAll('.overlay,.label3d,.lb').forEach(e=>e.remove());
 });
 // [名字, 方向, 目标, 半高, 剖切平面(null 或 [nx,ny,nz,常量])]
 const SUC=[-0.4425,2.10,0.871], GRP=[-0.2025,2.10,0.9155];
 const shots=[
   ['cup_top',   [0.001,1,0.001], SUC, 0.075, null],
   ['cup_iso',   [0.55,0.72,0.42], SUC, 0.085, null],
   ['cup_front', [0.05,0.30,1],    SUC, 0.085, null],
   ['grip_top',  [0.001,1,0.001], GRP, 0.075, null],
   ['grip_iso',  [0.55,0.72,0.42], GRP, 0.085, null],
   ['grip_front',[0.05,0.30,1],    GRP, 0.085, null],
   ['cup_slice', [0.55,0.10,0.60], SUC, 0.085, [0,0,1,0.871]],
   ['grip_slice',[0.55,0.10,0.60], GRP, 0.085, [0,0,1,0.9155]],
 ];
 for(const [nm,dir,tgt,half,clip] of shots){
   await pg.evaluate((d,t,h,cl)=>{ const v=window.__twin,c=v.camera,TH=window.__THREE;
     if(cl){ v.renderer.localClippingEnabled=true; v.scene.traverse(o=>{ if(o.isMesh&&o.material){ const ms=Array.isArray(o.material)?o.material:[o.material]; ms.forEach(m=>{ m.clippingPlanes=[new TH.Plane(new TH.Vector3(cl[0],cl[1],cl[2]),cl[3])]; m.clipShadows=true; m.needsUpdate=true; }); } }); }
     else { v.scene.traverse(o=>{ if(o.isMesh&&o.material){ const ms=Array.isArray(o.material)?o.material:[o.material]; ms.forEach(m=>{ if(m.clippingPlanes&&m.clippingPlanes.length){ m.clippingPlanes=[]; m.needsUpdate=true; } }); } }); }
     const tg=new TH.Vector3(t[0],t[1],t[2]);
     c.position.copy(new TH.Vector3(d[0],d[1],d[2]).normalize().multiplyScalar(1.6).add(tg));
     c.up.set(0,1,0); c.lookAt(tg);
     c.fov=2*Math.atan(h/1.6)*180/Math.PI; c.updateProjectionMatrix();
     v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene,c); },dir,tgt,half,clip);
   await wait(220);
   await pg.screenshot({path:path.join(OUT,TAG+'_'+nm+'.png')});
   console.log('shot',TAG+'_'+nm);
 }
 console.log('errs',errs);
 await b.close(); server.close();
})();
