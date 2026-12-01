const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9293,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1000,height:700});
 const pgErrs=[]; pg.on('pageerror',e=>pgErrs.push(e.message));
 await pg.goto('http://127.0.0.1:9293/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(900);
 const o=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   fa.trigger(); let g=0; while(fa.active&&g<30000){fa.update(0.02);g++;}
   v.scene.updateMatrixWorld(true);
   const f=n=>(+n).toFixed(3);
   // 场景里所有 FLOW_LID 组
   const groups=[]; v.scene.traverse(o=>{ if(o.name==='FLOW_LID'||o.name==='FLOW_BOX') groups.push(o); });
   const desc=o=>{const a=[];o.traverse(m=>{if(m.isMesh){const p=m.matrixWorld.elements;a.push(`${(m.name||'-')}#${m.uuid.slice(0,6)} world(${f(p[12])},${f(p[13])},${f(p[14])})`);}});return a;};
   return {
     lidGroups: groups.filter(g=>g.name==='FLOW_LID').length,
     lidGroupKidCounts: groups.filter(g=>g.name==='FLOW_LID').map(g=>g.children.length),
     lidDesc: desc(fa.lid),
     boxLidUUID: fa.boxLid? fa.boxLid.uuid.slice(0,6):null,
     boxLidParent: fa.boxLid? (fa.boxLid.parent.name||fa.boxLid.parent.type):null,
     chipDesc: desc(fa.chip),
   };
 });
 console.log(JSON.stringify(o,null,1));
 console.log('err: '+(pgErrs.length?pgErrs.join('|'):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
