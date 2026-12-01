const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9301,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:900});
pg.on('pageerror',e=>console.log('[pageerror]',e.message));
await pg.goto('http://127.0.0.1:9301/tools/qa/_cupglb.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__done,{timeout:60000});
console.log(JSON.stringify(await pg.evaluate(()=>window.__stats)));
for(const v of [['glb_front',[0,0,1]],['glb_side',[1,0,0]],['glb_iso',[0.6,0.3,0.8]],['glb_low',[0.4,-0.35,0.85]]]){
  await pg.evaluate(d=>window.__look(d),v[1]);
  await pg.screenshot({path:path.join(ROOT,'_checks',v[0]+'.png')});
}
await b.close();server.close();})();
