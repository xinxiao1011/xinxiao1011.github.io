// 第 105 轮：当前孪生体的末端放置台（隔离出图 + 阀座区域成员）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const OUT=path.join(ROOT,'_checks');
(async()=>{
 await new Promise(r=>server.listen(9346,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1100,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9346/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(600);
 await pg.evaluate(()=>{
   const st=document.createElement('style');
   st.textContent='#app > *:not(#stage), #stage > *:not(canvas) { display:none !important; }';
   document.head.appendChild(st);
   const s=document.getElementById('stage');
   s.style.position='fixed'; s.style.left='0'; s.style.top='0'; s.style.width='1100px'; s.style.height='900px'; s.style.zIndex='1';
   const v=window.__twin; v.setAnimationPlaying(false); v.setAutoRotate(false);
   try{ v.scene.traverse(o=>{ if(o.isCSS2DObject) o.visible=false; }); }catch(e){}
   document.querySelectorAll('.overlay,.label3d,.lb').forEach(e=>e.remove());
 });
 // 阀座区域成员
 const valve = await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin; v.scene.updateMatrixWorld(true);
   const out=[];
   v.scene.traverse(o=>{ if(!o.isMesh) return;
     const bb=new THREE.Box3().setFromObject(o);
     if(!(Math.min(bb.max.x,-0.60)>Math.max(bb.min.x,-0.78) && Math.min(bb.max.z,0.96)>Math.max(bb.min.z,0.78) && bb.max.y>2.12)) return;
     out.push({n:o.name,vis:o.visible,tris:o.geometry.index?o.geometry.index.count/3:0,
       bb:[bb.min.toArray().map(x=>+x.toFixed(3)),bb.max.toArray().map(x=>+x.toFixed(3))]});});
   return out;});
 console.log('=== 阀座一带（x −0.78~−0.60 / z 0.78~0.96 / y>2.12）===');
 valve.sort((a,b)=>b.tris-a.tris).forEach(x=>console.log(' ', x.vis?'V':'-', x.n.padEnd(24), String(x.tris).padStart(7), x.bb[0].join(',')+' ~ '+x.bb[1].join(',')));

 const shots=[['now_top',[0.02,1,0.02],[-0.51,2.0,0.87],0.52],['now_iso',[0.9,0.72,0.85],[-0.51,1.95,0.87],0.52],
              ['now_iso2',[-0.9,0.75,0.8],[-0.51,1.95,0.87],0.52],['now_front',[0,0.2,1],[-0.51,1.9,0.87],0.52]];
 for(const [nm,dir,tgt,half] of shots){
   await pg.evaluate((d,t,h)=>{ const v=window.__twin; const c=v.camera;
     const TH=window.__THREE;
     const tgt=new TH.Vector3(t[0],t[1],t[2]);
     c.position.copy(new TH.Vector3(d[0],d[1],d[2]).normalize().multiplyScalar(2.2).add(tgt));
     c.up.set(0,1,0); c.lookAt(tgt);
     c.fov=2*Math.atan(h/2.2)*180/Math.PI; c.updateProjectionMatrix();
     v.controls.target.copy(tgt); v.controls.update();
     v.renderer.render(v.scene,c);
   },dir,tgt,half);
   await wait(250);
   await pg.screenshot({path:path.join(OUT,'_tbl105_'+nm+'.png')});
   console.log('shot',nm);
 }
 console.log('errs',errs);
 await b.close(); server.close();
})();
