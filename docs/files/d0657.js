const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9203,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1300,height:900});
await pg.goto('http://127.0.0.1:9203/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const r=await pg.evaluate(()=>{
  const v=window.__twin,a=v.flowAction;
  a.trigger(); let g=0;
  while(a.active&&g<6000){a.update(1/60);g++;}
  const finalBox=a.box.position.toArray().map(n=>+n.toFixed(4));
  // 盒子是否沉入工装45内腔：盒底 vs 内腔底 1.9660
  const boxBottom=+(finalBox[1]-0.0585).toFixed(4);
  return {panelState:v.flowPanel.state,progress:+v.flowPanel.progress.toFixed(2),finalBox,boxBottom,cavityFloor:1.966,
    seated:Math.abs(boxBottom-1.966)<0.002, beltPaused:v.belt.paused, gripMounted:a.gripMounted};
});
console.log('FINAL:',JSON.stringify(r));
await b.close();server.close();})();
