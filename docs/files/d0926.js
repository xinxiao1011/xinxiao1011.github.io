const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9188,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:850});
await pg.goto('http://127.0.0.1:9188/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
// 把相机对准面板
await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin;
  v.labelsVisible=false; if(v.labelLayer) v.labelLayer.style.display='none';
  if(v.setAnimationPlaying) v.setAnimationPlaying(false);
  const p=v.beltPanel;
  v.camera.position.copy(p.slope.center.clone().addScaledVector(p.slope.normal, 1.1));
  v.controls.target.copy(p.slope.center); v.controls.update();
});
await new Promise(r=>setTimeout(r,700));
// 计算启动按钮和停止按钮的屏幕坐标，模拟点击
const btns=await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin;
  const m=v.beltPanel.mesh;
  // 按钮中心 UV（画布坐标换算）
  // BTN_START 中心: x=(36+228)/2=132, y=(92+244)/2=168 -> u=132/512, v=1-168/320
  // BTN_STOP 中心: x=(284+476)/2=380, y=168 -> u=380/512, v=1-168/320
  const toScreen=(u,vv)=>{
    // 面板世界点 = 面板局部 (u-0.5)*W, (v-0.5)*H -> 用 mesh 的矩阵
    const lx=(u-0.5)*0.46, ly=(vv-0.5)*0.30;
    const p=new THREE.Vector3(lx,ly,0).applyMatrix4(m.matrixWorld);
    return p.clone().project(v.camera);
  };
  const s1=toScreen(132/512, 1-168/320);
  const s2=toScreen(380/512, 1-168/320);
  const W=window.innerWidth,H=window.innerHeight;
  const c1={x:(s1.x*0.5+0.5)*W, y:(-s1.y*0.5+0.5)*H};
  const c2={x:(s2.x*0.5+0.5)*W, y:(-s2.y*0.5+0.5)*H};
  return {c1,c2, beltPaused:v.belt.paused};
});
const state0=await pg.evaluate(()=>({paused:window.__twin.belt.paused, running:window.__twin.beltPanel.running}));
// 点击停止按钮
await pg.mouse.click(btns.c2.x, btns.c2.y);
await new Promise(r=>setTimeout(r,300));
const state1=await pg.evaluate(()=>({paused:window.__twin.belt.paused, running:window.__twin.beltPanel.running}));
await pg.screenshot({path:ROOT+'/_checks/panel_stopped.png'});
// 点击启动按钮
await pg.mouse.click(btns.c1.x, btns.c1.y);
await new Promise(r=>setTimeout(r,300));
const state2=await pg.evaluate(()=>({paused:window.__twin.belt.paused, running:window.__twin.beltPanel.running}));
await pg.screenshot({path:ROOT+'/_checks/panel_running.png'});
console.log('state0',JSON.stringify(state0));
console.log('after stop click',JSON.stringify(state1));
console.log('after start click',JSON.stringify(state2));
await b.close();server.close();})();
