// 第 105 轮：新台体的悬停/点选 + 三块小定位块贴合检查
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const OUT=path.join(ROOT,'_checks');
(async()=>{
 await new Promise(r=>server.listen(9351,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9351/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(700);

 // 用射线直接打：台板顶面 / 台脚 / 三块小方块
 const ray = await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin;
   const rc=new THREE.Raycaster();
   const test=(x,y,z)=>{
     rc.set(new THREE.Vector3(x,3.5,z), new THREE.Vector3(0,-1,0));
     const hits=rc.intersectObjects(v.scene.children,true).filter(h=>h.object.visible);
     hits.sort((a,b)=>a.distance-b.distance);
     const h=hits[0];
     return h? {name:h.object.name, cn:h.object.userData&&h.object.userData.cn, y:+h.point.y.toFixed(4)} : null;
   };
   return {
     plate: test(-0.60,0,0.95),
     plate2: test(-0.90,0,0.70),
     leg: test(-0.90,0,0.68),
     block1: test(-0.817,0,0.708),
     block2: test(-0.48,0,0.708),
     block3: test(-0.243,0,0.708),
     padRight: test(-0.20,0,0.92),
     padLeft: test(-0.70,0,0.87),
   };
 });
 console.log('=== 竖射线命中（点 → 件名 / 中文名 / 命中高度）===');
 for(const [k,v] of Object.entries(ray)) console.log(' ', k.padEnd(9), JSON.stringify(v));

 // 点选：把台板中心投影到屏幕点击
 await pg.evaluate(()=>{ const v=window.__twin; v.resetView(); });
 await wait(400);
 const pt = await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin;
   const p=new THREE.Vector3(-0.60,2.120,0.95).project(v.camera);
   const r=v.renderer.domElement.getBoundingClientRect();
   return { x: r.left+(p.x*0.5+0.5)*r.width, y: r.top+(-p.y*0.5+0.5)*r.height };
 });
 await pg.mouse.move(pt.x, pt.y); await wait(500);
 const tip = await pg.evaluate(()=>({ tip:(document.getElementById('tip')||{}).textContent, tipShow:(document.getElementById('tip')||{className:''}).className }));
 await pg.mouse.click(pt.x, pt.y); await wait(600);
 const sel = await pg.evaluate(()=>({ sel:document.getElementById('hud-sel').textContent,
   name:document.getElementById('info-name').textContent,
   card:document.getElementById('card-info').classList.contains('show') }));
 await pg.screenshot({path:path.join(OUT,'_tbl105_pick.png')});
 console.log('hover', JSON.stringify(tip));
 console.log('select', JSON.stringify(sel));
 console.log('errs', errs);
 await b.close(); server.close();
})();
