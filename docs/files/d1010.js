const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9199,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:800});
await pg.goto('http://127.0.0.1:9199/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin; const L=[]; const f=n=>(+n).toFixed(4);
  const dump=name=>{
    const o=v.root.getObjectByName(name);
    if(!o){L.push(name+' => NOT FOUND');return;}
    const bb=new THREE.Box3().setFromObject(o);
    L.push(name+' => min('+f(bb.min.x)+','+f(bb.min.y)+','+f(bb.min.z)+') max('+f(bb.max.x)+','+f(bb.max.y)+','+f(bb.max.z)+') c('+f((bb.min.x+bb.max.x)/2)+','+f((bb.min.y+bb.max.y)/2)+','+f((bb.min.z+bb.max.z)/2)+')');
  };
  // 盒子台两个盒位凸台
  dump('工作台_工装142');
  dump('工作台_工装143');
  dump('工作台_工装03');
  // 固定台
  dump('工作台_工装45');
  // 摄像头
  dump('工作台_工装67');
  // 传送带
  dump('工作台_台面04');
  dump('工作台_台面09');
  // 机械臂底座（参考原点）
  dump('IRB_BASE');
  // 传送带上的料块（belt chips）
  dump('工作台_工装149');
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
