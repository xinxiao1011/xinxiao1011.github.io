const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9285,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 pg.on('pageerror',e=>console.log('[pageerror] '+e.message+'\n'+(e.stack||'').split('\n').slice(0,6).join('\n')));
 await pg.goto('http://127.0.0.1:9285/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1200);
 const r1=await pg.evaluate(()=>{
   const v=window.__twin;
   try { v.flowAction.trigger(); return {direct:'ok', active:v.flowAction.active, cycles:v.flowAction.cycles}; }
   catch(e){ return {direct:'throw: '+e.message, stack:(e.stack||'').split('\n').slice(0,5)}; }
 });
 console.log('直接 trigger: '+JSON.stringify(r1));
 await wait(800);
 const r2=await pg.evaluate(()=>{
   const v=window.__twin;
   // 找 HMI 按钮点击的公开入口
   const keys=Object.keys(v).filter(k=>/hmi|Hmi|HMI|trigger|start/i.test(k));
   let res={keys};
   try { if(v._hmiBtns&&v._hmiBtns[0]){ res.btn0=v._hmiBtns[0].userData.hmiBtn; } } catch(e){ res.btnErr=e.message; }
   return res;
 });
 console.log('入口探测: '+JSON.stringify(r2));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
