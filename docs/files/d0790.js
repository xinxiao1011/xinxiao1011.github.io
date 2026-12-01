// 第 106 轮：末端放置台一带「吸盘 / 夹爪」全量清点（独立件 + 合批件 + 每个件的世界位置）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9360,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1200,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9360/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(600);

 const r = await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin; v.scene.updateMatrixWorld(true);
   const box=o=>{const b=new THREE.Box3().setFromObject(o);return [b.min.toArray().map(x=>+x.toFixed(4)),b.max.toArray().map(x=>+x.toFixed(4))];};
   const out={named:[],under:[],batches:[]};
   // 1) 名字/中文名里带 吸盘/夹爪/VAC/GRIP/CUP/TOOL 的
   v.scene.traverse(o=>{
     if(!o.isMesh) return;
     const n=o.name||'', cn=(o.userData&&o.userData.cn)||'';
     if(/吸盘|夹爪|VAC|GRIP|CUP|FLOW_TOOL|FLOW_VAC/i.test(n+' '+cn)){
       out.named.push({n,cn,vis:o.visible,tris:o.geometry.index?o.geometry.index.count/3:0,
         bb:box(o),parent:(o.parent&&o.parent.name)||(o.parent&&o.parent.type),mat:(o.material&&o.material.name)||''});
     }
   });
   // 2) 台板腹下（y 1.64~2.085）落在台体平面范围内的所有件
   const X0=-0.96,X1=-0.05,Z0=0.63,Z1=1.11,Y0=1.640,Y1=2.0860;
   v.scene.traverse(o=>{
     if(!o.isMesh||/^BATCH_/.test(o.name)) return;
     const bb=new THREE.Box3().setFromObject(o);
     if(!(Math.min(bb.max.x,X1)>Math.max(bb.min.x,X0)&&Math.min(bb.max.y,Y1)>Math.max(bb.min.y,Y0)&&Math.min(bb.max.z,Z1)>Math.max(bb.min.z,Z0))) return;
     if(!(bb.max.y<2.0900)) return;   // 只要腹下的
     out.under.push({n:o.name||'(无名)',cn:(o.userData&&o.userData.cn)||'',vis:o.visible,
       tris:o.geometry.index?o.geometry.index.count/3:0,bb:box(o),mat:(o.material&&o.material.name)||''});
   });
   // 3) 所有 BATCH 及其是否可见
   v.scene.traverse(o=>{ if(o.isMesh&&/^BATCH_/.test(o.name)) out.batches.push({n:o.name,vis:o.visible,
     tris:o.geometry.index?o.geometry.index.count/3:0}); });
   out.parts=(v.meshes||[]).length;
   out.flow={gripParts:(window.__flow&&window.__flow.gripParts||[]).length,
             gripBatches:(window.__flow&&window.__flow.gripBatches||[]).length};
   return out;
 });
 const pad=s=>String(s).padEnd(24);
 console.log('=== 命名的吸盘/夹爪件（'+r.named.length+'）===');
 r.named.sort((a,b)=>b.tris-a.tris).forEach(x=>console.log(' ',(x.vis?'V':'-'),pad(x.n),pad(x.cn),String(x.tris).padStart(7),x.bb[0].join(',')+' ~ '+x.bb[1].join(','),x.parent));
 console.log('\n=== 台板腹下独立件（'+r.under.length+'）===');
 r.under.sort((a,b)=>b.tris-a.tris).forEach(x=>console.log(' ',(x.vis?'V':'-'),pad(x.n),pad(x.cn),String(x.tris).padStart(7),x.bb[0].join(',')+' ~ '+x.bb[1].join(','),x.mat));
 console.log('\n=== BATCH ===');
 r.batches.forEach(x=>console.log(' ',(x.vis?'V':'-'),pad(x.n),String(x.tris).padStart(8)));
 console.log('\nparts',r.parts,'flow',JSON.stringify(r.flow),'errs',errs);
 await b.close(); server.close();
})();
