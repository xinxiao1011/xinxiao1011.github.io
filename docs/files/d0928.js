const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9190,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:850});
await pg.goto('http://127.0.0.1:9190/index.html?v='+Date.now(),{waitUntil:'load'});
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
// 用 canvas 元素的实际位置 + 投影，精确点击
const clickBtn = async (uvx, uvy) => {
  const pos = await pg.evaluate((ux, uy) => {
    const THREE=window.__THREE; const v=window.__twin;
    const m=v.beltPanel.mesh;
    const lx=(ux-0.5)*0.46, ly=(uy-0.5)*0.30;
    const p=new THREE.Vector3(lx,ly,0).applyMatrix4(m.matrixWorld).project(v.camera);
    const r=v.renderer.domElement.getBoundingClientRect();
    return {
      x: r.left + (p.x*0.5+0.5)*r.width,
      y: r.top + (-p.y*0.5+0.5)*r.height
    };
  }, uvx, uvy);
  await pg.mouse.move(pos.x, pos.y);
  await pg.mouse.down();
  await pg.mouse.up();
  await new Promise(r=>setTimeout(r,250));
};
const read = () => pg.evaluate(()=>({running:window.__twin.beltPanel.running, paused:window.__twin.belt.paused}));
console.log('init:', JSON.stringify(await read()));
// 停止按钮 uv = (380/512, 1-168/320)
await clickBtn(380/512, 1-168/320);
console.log('after STOP click:', JSON.stringify(await read()));
await pg.screenshot({path:ROOT+'/_checks/panel_stopped.png'});
// 启动按钮 uv = (132/512, 1-168/320)
await clickBtn(132/512, 1-168/320);
console.log('after START click:', JSON.stringify(await read()));
await pg.screenshot({path:ROOT+'/_checks/panel_running.png'});
await b.close();server.close();})();
