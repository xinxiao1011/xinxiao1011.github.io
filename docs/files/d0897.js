const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9202,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:850});
await pg.goto('http://127.0.0.1:9202/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin;
  v.labelsVisible=false; if(v.labelLayer) v.labelLayer.style.display='none';
  if(v.setAnimationPlaying) v.setAnimationPlaying(false);
  // 全景视角
  v.camera.position.set(2.2, 3.2, 2.2);
  v.controls.target.set(0.4, 2.0, 0.0); v.controls.update();
});
await new Promise(r=>setTimeout(r,700));
// 直接调用 trigger 并手动推进到各段
await pg.evaluate(()=>{ window.__twin.multiAction.trigger(); });
// 段1：接近盒子台（夹取）
await pg.evaluate(()=>{ const a=window.__twin.multiAction; a.seg=1; a.t=0.5; a.prevPose=a.setPose?a.prevPose:a.prevPose; });
await new Promise(r=>setTimeout(r,300));
// 手动设置到"夹住盒子"状态
await pg.evaluate(()=>{
  const a=window.__twin.multiAction; const THREE=window.__THREE;
  a.held=true; a.box.visible=true; a.box.position.set(0.111,2.242,-1.236);
  a.setPose({j1:2.6030,j2:0.3600,j3:0.6780,j5:0.5328}); a.setGrip(1);
});
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:ROOT+'/_checks/move_stage_pick.png'});
// 放到传送带
await pg.evaluate(()=>{
  const a=window.__twin.multiAction;
  a.held=false; a.box.position.set(0.961,2.067,0.760);
  a.setPose({j1:0.8901,j2:1.0080,j3:-0.2880,j5:0.8508}); a.setGrip(0);
});
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:ROOT+'/_checks/move_stage_belt.png'});
// 放到固定台
await pg.evaluate(()=>{
  const a=window.__twin.multiAction;
  a.held=false; a.box.position.set(0.416,2.118,0.122);
  a.setPose({j1:1.0472,j2:0.4590,j3:0.7350,j5:0.3768}); a.setGrip(0);
});
await new Promise(r=>setTimeout(r,400));
await pg.screenshot({path:ROOT+'/_checks/move_stage_fix.png'});
console.log('stages shot done');
await b.close();server.close();})();
