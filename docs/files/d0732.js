// 数值验证：面板世界包围盒 vs 斜面世界范围，确认覆盖关系
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9208,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9208/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const panel=v.scene.getObjectByName('HMI_PANEL');
  const pbb=new THREE.Box3().setFromObject(panel);
  L.push('面板 worldBB:');
  L.push(`  center=(${f((pbb.min.x+pbb.max.x)/2)},${f((pbb.min.y+pbb.max.y)/2)},${f((pbb.min.z+pbb.max.z)/2)})`);
  L.push(`  min=(${f(pbb.min.x)},${f(pbb.min.y)},${f(pbb.min.z)}) max=(${f(pbb.max.x)},${f(pbb.max.y)},${f(pbb.max.z)})`);
  L.push(`  size=(${f(pbb.max.x-pbb.min.x)},${f(pbb.max.y-pbb.min.y)},${f(pbb.max.z-pbb.min.z)})`);
  // 面板局部轴世界方向
  const ax=new THREE.Vector3(1,0,0).transformDirection(panel.matrixWorld);
  const ay=new THREE.Vector3(0,1,0).transformDirection(panel.matrixWorld);
  const az=new THREE.Vector3(0,0,1).transformDirection(panel.matrixWorld);
  L.push(`局部X世界=(${f(ax.x)},${f(ax.y)},${f(ax.z)})`);
  L.push(`局部Y世界=(${f(ay.x)},${f(ay.y)},${f(ay.z)})`);
  L.push(`局部Z世界=(${f(az.x)},${f(az.y)},${f(az.z)})`);
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
