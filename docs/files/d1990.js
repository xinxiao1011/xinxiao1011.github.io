// 第 106 轮验收：全场景里还有没有「吸盘 / 夹爪」的件、部件树里还有没有这两行、流程里会不会再冒出来
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9370,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9370/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(700);

 // 1) 场景里所有跟吸盘/夹爪沾边的可见网格
 const scan = await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin; v.scene.updateMatrixWorld(true);
   const vis=[], hid=[];
   v.scene.traverse(o=>{
     if(!o.isMesh) return;
     const n=o.name||'', cn=(o.userData&&o.userData.cn)||'';
     if(!/吸盘|夹爪|VAC|GRIP|CUP_MOUNT|FLOW_VAC|FLOW_TOOL/i.test(n+' '+cn)) return;
     const bb=new THREE.Box3().setFromObject(o);
     const rec={n,cn,vis:o.visible,tris:o.geometry.index?o.geometry.index.count/3:(o.geometry.attributes.position?o.geometry.attributes.position.count/3:0),
       parent:(o.parent&&o.parent.name)||'',
       bb:[bb.min.toArray().map(x=>+x.toFixed(3)),bb.max.toArray().map(x=>+x.toFixed(3))]};
     (o.visible?vis:hid).push(rec);
   });
   return {vis,hid,parts:v.meshes.length,
     flow:{toolVisible:v.flowAction&&v.flowAction.tool&&v.flowAction.tool.visible,
           vacVisible:v.flowAction&&v.flowAction.vac&&v.flowAction.vac.visible,
           vacPoint:v.flowAction?v.flowAction.vacPoint().toArray().map(x=>+x.toFixed(3)):null,
           gripPoint:v.flowAction?(()=>{try{return v.flowAction.gripPoint().toArray().map(x=>+x.toFixed(3));}catch(e){return 'ERR '+e.message;}})():null}};
 });
 console.log('=== 可见的「吸盘/夹爪」网格 ===');
 if(!scan.vis.length) console.log('  （没有）');
 scan.vis.forEach(x=>console.log('  V', x.n.padEnd(20), x.cn.padEnd(12), String(x.tris).padStart(7), x.bb[0].join(',')+' ~ '+x.bb[1].join(',')));
 console.log('\n=== 隐藏/空 group 的同类对象 ===');
 scan.hid.forEach(x=>console.log('  -', x.n.padEnd(20), x.cn.padEnd(12), String(x.tris).padStart(7), 'parent='+x.parent));
 console.log('\n部件数', scan.parts, ' flow:', JSON.stringify(scan.flow));

 // 2) 部件树里还有没有这两行
 const tree = await pg.evaluate(()=>{
   const leaves=[...document.querySelectorAll('#tree .leaf')].map(e=>e.textContent);
   return {total:leaves.length, hit:leaves.filter(t=>/吸盘|夹爪/.test(t))};
 });
 console.log('\n部件树叶子', tree.total, ' 含「吸盘/夹爪」的:', JSON.stringify(tree.hit));

 // 3) 标签里还有没有这两条
 const labels = await pg.evaluate(()=>(window.__twin.labels||[]).map(l=>(l.text||'').trim()).filter(Boolean));
 console.log('标签（' + labels.length + '条）:', JSON.stringify(labels));

 // 4) 流程一到流程二跑 40 秒，每 2 秒看一下有没有吸盘/夹爪冒出来
 await pg.evaluate(()=>{ const v=window.__twin; v.flowAction.start && v.flowAction.start(0); });
 const seen=[];
 for(let i=0;i<20;i++){
   await wait(2000);
   const s=await pg.evaluate(()=>{
     const v=window.__twin; let n=0, names=[];
     v.scene.traverse(o=>{ if(o.isMesh&&o.visible){ const nm=o.name||'';
       if(/^VAC_|^GRIP_|CUP_MOUNT|^补_夹爪/.test(nm)){ n++; if(names.length<4)names.push(nm); } }});
     return {t:+(v.flowAction.elapsed||0).toFixed(1), stage:v.flowAction.stage, seg:v.flowAction.seg, n, names};
   });
   if(s.n) seen.push(s);
 }
 console.log('\n流程中冒出的吸盘/夹爪网格：', seen.length? JSON.stringify(seen.slice(0,3)) : '（0 次，全程没有）');
 console.log('errs', errs);
 await b.close(); server.close();
})();
