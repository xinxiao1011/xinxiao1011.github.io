const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9194,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:850});
await pg.goto('http://127.0.0.1:9194/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin;
  v.labelsVisible=false; if(v.labelLayer) v.labelLayer.style.display='none';
  if(v.setAnimationPlaying) v.setAnimationPlaying(false);
  const p=v.armPanel;
  v.camera.position.copy(p.slope.center.clone().addScaledVector(p.slope.normal, 1.4));
  v.controls.target.copy(p.slope.center); v.controls.update();
});
await new Promise(r=>setTimeout(r,700));
const clickBtn=async(ux,uy)=>{
  const pos=await pg.evaluate((ux,uy)=>{
    const THREE=window.__THREE; const v=window.__twin;
    const m=v.armPanel.mesh;
    const lx=(ux-0.5)*0.46, ly=(uy-0.5)*0.16;
    const p=new THREE.Vector3(lx,ly,0).applyMatrix4(m.matrixWorld).project(v.camera);
    const r=v.renderer.domElement.getBoundingClientRect();
    return {x:r.left+(p.x*0.5+0.5)*r.width, y:r.top+(-p.y*0.5+0.5)*r.height};
  },ux,uy);
  await pg.mouse.move(pos.x,pos.y); await pg.mouse.down(); await pg.mouse.up();
  await new Promise(r=>setTimeout(r,300));
};
const read=()=>pg.evaluate(()=>({state:window.__twin.armPanel.state, active:window.__twin.action.active, progress:window.__twin.armPanel.progress}));
console.log('init:', JSON.stringify(await read()));
// 启动按钮 uv=(98/512, 1-108/180)
await clickBtn(98/512, 1-108/180);
console.log('after START:', JSON.stringify(await read()));
await new Promise(r=>setTimeout(r,600));
console.log('mid-action:', JSON.stringify(await read()));
await pg.screenshot({path:ROOT+'/_checks/armpanel_running.png'});
// 急停按钮 uv=(256/512, 1-108/180)
await clickBtn(256/512, 1-108/180);
console.log('after STOP:', JSON.stringify(await read()));
await pg.screenshot({path:ROOT+'/_checks/armpanel_stopped.png'});
// 复位按钮 uv=(414/512, 1-108/180)
await clickBtn(414/512, 1-108/180);
console.log('after RESET:', JSON.stringify(await read()));
await b.close();server.close();})();
