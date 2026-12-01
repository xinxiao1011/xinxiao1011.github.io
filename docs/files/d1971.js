// 确认流程结束后夹爪部件替身的 position 精确回到 toolHome
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9195,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9195/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const v=window.__twin,a=v.flowAction;const f=n=>(+n).toFixed(4);
  a.trigger();let g=0;while(a.active&&g<8000){a.update(1/60);g++;}
  return `tool.position=(${f(a.tool.position.x)},${f(a.tool.position.y)},${f(a.tool.position.z)}) rotation=(${f(a.tool.rotation.x)},${f(a.tool.rotation.y)},${f(a.tool.rotation.z)}) toolHome=(${f(a.toolHome.x)},${f(a.toolHome.y)},${f(a.toolHome.z)}) parent=${a.tool.parent? (a.tool.parent.name||a.tool.parent.type):'none'}`;
});
console.log(out);
await b.close();server.close();})();
