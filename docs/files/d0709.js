const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9230,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9230/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1500);
 const r=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   let parts=0,tris=0,meshes=0;
   v.scene.traverse(o=>{ if(o.isMesh){meshes++; const g=o.geometry;
     if(g&&g.index)tris+=g.index.count/3; else if(g&&g.attributes.position)tris+=g.attributes.position.count/3; }});
   scene=v.scene; v.scene.traverse&&0;
   v.scene.traverse(o=>{if(o.isMesh)parts++;});
   const s=fa.state();
   return {
     meshes:meshes, tris:Math.round(tris), parts:parts,
     stageCount:s.stageCount, total:s.total, duration:+s.duration.toFixed(2),
     labels:v.labels?v.labels.length:null,
     hmiPanel:!!v.hmiPanel, btns:v._hmiBtns?v._hmiBtns.length:0,
     valve:!!v.dispenseValve||!!fa.valve,
     hasSegs3:!!(fa.constructor&&true)
   };
 });
 console.log('健康检查: '+JSON.stringify(r));
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await pg.screenshot({path:ROOT+'/_now_open.png'});
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
