const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9183,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:850});
await pg.goto('http://127.0.0.1:9183/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
// 关标签，正面看 HMI 斜面（法线方向）
await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin;
  v.labelsVisible=false; if(v.labelLayer) v.labelLayer.style.display='none';
  if(v.setAnimationPlaying) v.setAnimationPlaying(false);
  const o=v.root.getObjectByName('工作台_工装71');
  const bb=new THREE.Box3().setFromObject(o);
  const c=bb.getCenter(new THREE.Vector3());
  const n=new THREE.Vector3(0.8310,0.5562,0);
  v.camera.position.copy(c.clone().addScaledVector(n, 1.5));
  v.controls.target.copy(c); v.controls.update();
});
await new Promise(r=>setTimeout(r,700));
await pg.screenshot({path:ROOT+'/_checks/panel_front.png'});
// 再拍一个带面板总览角度（能看到面板与斜面的贴合关系）
await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin;
  const o=v.root.getObjectByName('工作台_工装71');
  const bb=new THREE.Box3().setFromObject(o);
  const c=bb.getCenter(new THREE.Vector3());
  const n=new THREE.Vector3(0.8310,0.5562,0);
  // 侧前方角度：能看到面板是否悬空/歪斜
  v.camera.position.set(c.x+n.x*1.3+0.9, c.y+n.y*1.3+0.5, c.z+1.0);
  v.controls.target.copy(c); v.controls.update();
});
await new Promise(r=>setTimeout(r,500));
await pg.screenshot({path:ROOT+'/_checks/panel_side.png'});
console.log('done');
await b.close();server.close();})();
