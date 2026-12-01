const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9192,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:850});
await pg.goto('http://127.0.0.1:9192/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin;
  if(v.setAnimationPlaying) v.setAnimationPlaying(false);
  const o=v.root.getObjectByName('工作台_工装45');
  const bb=new THREE.Box3().setFromObject(o);
  const c=bb.getCenter(new THREE.Vector3());
  v.camera.position.set(c.x+1.4, c.y+0.9, c.z+1.6);
  v.controls.target.copy(c); v.controls.update();
});
await new Promise(r=>setTimeout(r,700));
await pg.screenshot({path:ROOT+'/_checks/fix45.png'});
// 检查标签重叠：读取所有标签的屏幕位置
const lap=await pg.evaluate(()=>{
  const v=window.__twin;
  if(!v.labels) return 'no labels';
  const visible=v.labels.filter(L=>L.el.style.display!=='none');
  const rects=visible.map(L=>{ const r=L.el.getBoundingClientRect(); return {text:L.spec.text, x:r.left, y:r.top, w:r.width, h:r.height}; });
  return {count:visible.length, rects:rects};
});
console.log('labels visible:', JSON.stringify(lap.count));
const fix=lap.rects.find(r=>r.text==='固定台');
console.log('固定台 label rect:', JSON.stringify(fix));
await b.close();server.close();})();
