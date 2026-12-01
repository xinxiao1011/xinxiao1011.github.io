const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9201,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:850});
await pg.goto('http://127.0.0.1:9201/index.html?v='+Date.now(),{waitUntil:'load'});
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
// 点击「搬运」按钮（BTN_MOVE 中心 uv）
const clickMove=async()=>{
  const pos=await pg.evaluate(()=>{
    const THREE=window.__THREE; const v=window.__twin;
    const m=v.armPanel.mesh;
    const ux=(16+136)/2/512, uy=1-(58+158)/2/180;
    const lx=(ux-0.5)*0.46, ly=(uy-0.5)*0.16;
    const p=new THREE.Vector3(lx,ly,0).applyMatrix4(m.matrixWorld).project(v.camera);
    const r=v.renderer.domElement.getBoundingClientRect();
    return {x:r.left+(p.x*0.5+0.5)*r.width, y:r.top+(-p.y*0.5+0.5)*r.height};
  });
  await pg.mouse.move(pos.x,pos.y); await pg.mouse.down(); await pg.mouse.up();
  await new Promise(r=>setTimeout(r,300));
};
const read=()=>pg.evaluate(()=>({state:window.__twin.armPanel.state, active:window.__twin.multiAction.active, seg:window.__twin.multiAction.seg, progress:window.__twin.armPanel.progress, boxVisible:window.__twin.multiAction.box.visible, boxPos:window.__twin.multiAction.box.position.toArray().map(n=>+n.toFixed(3))}));
console.log('init:', JSON.stringify(await read()));
await clickMove();
console.log('after MOVE click:', JSON.stringify(await read()));
// 等待几秒让动作推进到放传送带阶段
await new Promise(r=>setTimeout(r,3000));
console.log('mid (belt phase):', JSON.stringify(await read()));
await new Promise(r=>setTimeout(r,5000));
console.log('late (fix phase):', JSON.stringify(await read()));
// 等动作完成
await new Promise(r=>setTimeout(r,5000));
console.log('done:', JSON.stringify(await read()));
await b.close();server.close();})();
