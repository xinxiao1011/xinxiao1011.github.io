// 第 106 轮：用第 105 轮「改前」同款机位出「改后」四张，便于逐格对照
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const OUT=path.join(ROOT,'_checks');
(async()=>{
 await new Promise(r=>server.listen(9371,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1100,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9371/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(600);
 await pg.evaluate(()=>{
   const st=document.createElement('style');
   st.textContent='#app > *:not(#stage), #stage > *:not(canvas){display:none !important;}';
   document.head.appendChild(st);
   const s=document.getElementById('stage');
   s.style.position='fixed'; s.style.left='0'; s.style.top='0'; s.style.width='1100px'; s.style.height='900px'; s.style.zIndex='1';
   const v=window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
   try{ v.scene.traverse(o=>{ if(o.isCSS2DObject) o.visible=false; }); }catch(e){}
   document.querySelectorAll('.overlay,.label3d,.lb').forEach(e=>e.remove());
 });
 // 与 _tbl_verify.js（第 105 轮）逐字相同的机位
 const shots=[['p106_under',[0.35,-0.85,0.55],[-0.45,1.95,0.90],0.35],
              ['p106_cup',[0.5,0.55,0.75],[-0.44,2.02,0.87],0.16],
              ['p106_grip',[0.45,0.5,0.8],[-0.19,2.00,0.92],0.16],
              ['p106_top',[0.02,1,0.02],[-0.51,2.0,0.87],0.55]];
 for(const [nm,dir,tgt,half] of shots){
   await pg.evaluate((d,t,h)=>{ const v=window.__twin,c=v.camera,TH=window.__THREE;
     const tg=new TH.Vector3(t[0],t[1],t[2]);
     c.position.copy(new TH.Vector3(d[0],d[1],d[2]).normalize().multiplyScalar(1.6).add(tg));
     c.up.set(0,1,0); c.lookAt(tg);
     c.fov=2*Math.atan(h/1.6)*180/Math.PI; c.updateProjectionMatrix();
     v.controls.target.copy(tg); v.controls.update(); v.renderer.render(v.scene,c); },dir,tgt,half);
   await wait(220);
   await pg.screenshot({path:path.join(OUT,nm+'.png')});
   console.log('shot',nm);
 }
 console.log('errs',errs);
 await b.close(); server.close();
})();
