// 第 107 轮：常规视角 / 腹下仰视 出图（看整体是否自然）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const OUT=path.join(ROOT,'_checks');
(async()=>{
 await new Promise(r=>server.listen(9377,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1200,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9377/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(900);
 const hide=()=>pg.evaluate(()=>{
   const st=document.createElement('style');
   st.textContent='#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
   document.head.appendChild(st);
   const s=document.getElementById('stage');
   s.style.position='fixed'; s.style.left='0'; s.style.top='0'; s.style.width='1200px'; s.style.height='900px'; s.style.zIndex='1';
   const v=window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
   try{ v.scene.traverse(o=>{ if(o.isCSS2DObject) o.visible=false; }); }catch(e){}
   document.querySelectorAll('.overlay,.label3d,.lb').forEach(e=>e.remove());
 });
 await hide();
 const shot=async(nm,dir,tgt,dist,half)=>{
   await pg.evaluate((d,t,dd,h)=>{ const v=window.__twin,c=v.camera,TH=window.__THREE;
     const tg=new TH.Vector3(t[0],t[1],t[2]);
     c.position.copy(new TH.Vector3(d[0],d[1],d[2]).normalize().multiplyScalar(dd).add(tg));
     c.up.set(0,1,0); c.lookAt(tg);
     c.fov=2*Math.atan(h/dd)*180/Math.PI; c.updateProjectionMatrix();
     v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene,c); },dir,tgt,dist,half);
   await wait(260);
   await pg.screenshot({path:path.join(OUT,'_t107d_'+nm+'.png')});
   console.log('shot',nm);
 };
 // 常规：从东南方 2.2m 看放置台
 await shot('mid', [0.75,0.55,0.85], [-0.50,2.05,0.87], 2.2, 0.34);
 // 更近一点，45° 俯视整个台面
 await shot('near', [0.55,0.85,0.62], [-0.42,2.11,0.87], 1.1, 0.16);
 // 腹下仰视（看坑底背面有没有破）
 await shot('below', [0.35,-0.72,0.60], [-0.44,2.00,0.87], 0.85, 0.16);
 console.log('errs',errs);
 await b.close(); server.close();
})();
