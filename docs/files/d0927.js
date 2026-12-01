const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9189,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:850});
await pg.goto('http://127.0.0.1:9189/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin;
  v.labelsVisible=false; if(v.labelLayer) v.labelLayer.style.display='none';
  if(v.setAnimationPlaying) v.setAnimationPlaying(false);
  const p=v.beltPanel;
  v.camera.position.copy(p.slope.center.clone().addScaledVector(p.slope.normal, 1.1));
  v.controls.target.copy(p.slope.center); v.controls.update();
});
await new Promise(r=>setTimeout(r,700));
// 直接测试 setRunning
const r1=await pg.evaluate(()=>{
  const v=window.__twin;
  const before=v.beltPanel.running;
  const ret=v.beltPanel.setRunning(false);
  return {before, ret, after:v.beltPanel.running, paused:v.belt.paused};
});
console.log('setRunning(false) direct:', JSON.stringify(r1));
// 直接测试 hitButton 的 UV 映射
const r2=await pg.evaluate(()=>{
  const v=window.__twin;
  // 模拟点击 stop 按钮中心对应的 uv
  const uv={x:380/512, y:1-168/320};
  return {btn:v.beltPanel.hitButton(uv)};
});
console.log('hitButton(stop-center-uv):', JSON.stringify(r2));
const r3=await pg.evaluate(()=>{
  const v=window.__twin;
  const uv={x:132/512, y:1-168/320};
  return {btn:v.beltPanel.hitButton(uv)};
});
console.log('hitButton(start-center-uv):', JSON.stringify(r3));
await b.close();server.close();})();
