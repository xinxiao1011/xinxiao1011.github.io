// 第 105 轮验收：新台体身份 / 吸盘与夹爪装配间隙 / 旧件是否残留 / 标签锚点
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const OUT=path.join(ROOT,'_checks');
(async()=>{
 await new Promise(r=>server.listen(9349,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1100,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9349/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(600);

 const r = await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin; v.scene.updateMatrixWorld(true);
   const box=o=>{const b=new THREE.Box3().setFromObject(o);return [b.min.toArray().map(x=>+x.toFixed(4)),b.max.toArray().map(x=>+x.toFixed(4))];};
   const out={};
   // 1) 场景里还有几个叫 工作台_工装01 的 mesh
   const same=[]; v.scene.traverse(o=>{ if(o.isMesh&&o.name==='工作台_工装01') same.push({
     tris:o.geometry.index?o.geometry.index.count/3:0, vis:o.visible, parent:o.parent&&o.parent.name,
     cn:o.userData&&o.userData.cn, noBatch:!!(o.userData&&o.userData.noBatch), bb:box(o)}); });
   out.sameName=same;
   // 2) 台上件 / 吸盘 / 夹爪 / 固定盘 的位置关系
   const byName=n=>{const a=[];v.scene.traverse(o=>{if(o.isMesh&&o.name===n)a.push(o);});return a;};
   out.vac = byName('VAC_ALU').map(box);
   out.rubber = byName('VAC_RUBBER').map(box);
   out.gripBody = byName('GRIP_BODY').map(box);
   out.gripFinger = (byName('GRIP_FINGER_P').concat(byName('GRIP_FINGER_N'))).map(box);
   const plate=[];v.scene.traverse(o=>{if(o.isMesh&&o.userData&&o.userData.cn==='吸盘·固定盘')plate.push(box(o));});
   out.mountPlate=plate;
   // 3) 旧件残留：是否还有 工装08/61/64/73/106
   const leftovers=[]; v.scene.traverse(o=>{ if(o.isMesh && /^工作台_工装(08|61|64|73|106|161)$/.test(o.name)) leftovers.push({n:o.name,vis:o.visible,parent:o.parent&&o.parent.name}); });
   out.leftovers=leftovers;
   // 4) 标签
   out.labels=(v.labels||[]).map(l=>({t:l.text||l.el&&l.el.textContent, has:!!l.mesh, m:l.mesh&&l.mesh.name}));
   // 5) 台体顶面高度（从新网格几何里量）
   const t=same[0];
   out.tableTop=t?t.bb[1][1]:null;
   out.parts=(v.meshes||[]).length;
   return out;
 });
 console.log('=== 同名 mesh ===', JSON.stringify(r.sameName,null,1));
 console.log('\nVAC_ALU   ', JSON.stringify(r.vac));
 console.log('VAC_RUBBER', JSON.stringify(r.rubber));
 console.log('吸盘固定盘', JSON.stringify(r.mountPlate));
 console.log('GRIP_BODY ', JSON.stringify(r.gripBody));
 console.log('GRIP 指爪 ', JSON.stringify(r.gripFinger));
console.log('\n旧件残留', JSON.stringify(r.leftovers));
 console.log('\n标签', JSON.stringify(r.labels.map(x=>x.t+'→'+x.m)));
 console.log('部件数', r.parts, ' errs', errs);

 // 出图：俯视 / 腹下仰视 / 吸盘位特写 / 夹爪位特写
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
 const shots=[['v_top',[0.02,1,0.02],[-0.51,2.0,0.87],0.55],
              ['v_under',[0.35,-0.85,0.55],[-0.45,1.95,0.90],0.35],
              ['v_cup',[0.5,0.55,0.75],[-0.44,2.02,0.87],0.16],
              ['v_grip',[0.45,0.5,0.8],[-0.19,2.00,0.92],0.16],
              ['v_edge',[-0.5,0.45,-0.85],[-0.51,2.05,0.87],0.55]];
 for(const [nm,dir,tgt,half] of shots){
   await pg.evaluate((d,t,h)=>{ const v=window.__twin,c=v.camera,TH=window.__THREE;
     const tgt=new TH.Vector3(t[0],t[1],t[2]);
     c.position.copy(new TH.Vector3(d[0],d[1],d[2]).normalize().multiplyScalar(1.6).add(tgt));
     c.up.set(0,1,0); c.lookAt(tgt);
     c.fov=2*Math.atan(h/1.6)*180/Math.PI; c.updateProjectionMatrix();
     v.controls.target.copy(tgt); v.controls.update(); v.renderer.render(v.scene,c); },dir,tgt,half);
   await wait(250);
   await pg.screenshot({path:path.join(OUT,'_tbl105_'+nm+'.png')});
   console.log('shot',nm);
 }
 await b.close(); server.close();
})();
