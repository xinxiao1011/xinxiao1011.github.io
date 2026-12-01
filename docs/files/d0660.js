// 复位后第三格盒子是否补回（盒子=1 只被夹走那只，第一格始终不动）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9217,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9217/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,500));
console.log(await pg.evaluate(()=>{
  const v=window.__twin,L=[];
  const vis=()=>['third','first'].map(k=>k+'='+((v.scene.getObjectByName('补_盒台盒子_'+k+'_盒体')||{}).visible)).join(' ');
  L.push('初始        '+vis());
  v.flowAction.trigger(); L.push('启动后      '+vis());
  v.flowAction.stop();   L.push('停止后      '+vis());
  v.flowAction.trigger(); L.push('再启动      '+vis());
  v.flowAction.reset();  L.push('复位后      '+vis());
  return L.join('\n');
}));
await b.close();server.close();})();
