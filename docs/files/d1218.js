// 查询所有关键工位部件的世界包围盒和中心（供控制面板 + 流程定位用）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9183,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:900});
await pg.goto('http://127.0.0.1:9183/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const v=window.__twin;const f=n=>(+n).toFixed(4);const L=[];
  const dump=n=>{
    const o=v.root.getObjectByName(n);
    if(!o){L.push(n+' => NOT FOUND');return;}
    const bb=new (o.position.constructor===undefined?window.__THREE.Box3:window.__THREE.Box3)().setFromObject(o);
    const c=bb.getCenter(new (window.__THREE.Vector3)());
    L.push(`${n}: center=(${f(c.x)},${f(c.y)},${f(c.z)}) size=(${f(bb.max.x-bb.min.x)},${f(bb.max.y-bb.min.y)},${f(bb.max.z-bb.min.z)}) min=(${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)}) max=(${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)})`);
  };
  // HMI 斜面
  dump('工作台_工装71');
  // 末端放置台（工装01）+ 台板下夹指（夹爪标签 GRIP 挂这里）
  dump('工作台_工装01');
  // 盒子台 + 盒子位凸台
  dump('工作台_工装03');
  dump('工作台_工装142');
  dump('工作台_工装143');
  // 传送带
  dump('工作台_台面04');
  dump('工作台_台面09');
  // 固定台
  dump('工作台_工装02');   // 芯片台（可能是固定台？）
  // 摄像头
  dump('补_摄像头'); 
  return L.join('\n');
});
console.log(out);
// 列出所有含关键词的部件名
const names=await pg.evaluate(()=>{
  const v=window.__twin;const out=[];
  v.root.traverse(o=>{if(o.name&&/摄像|固定|盒子|盒|台面|工装71|工装01|工装03|工装02|放置|夹|HMI|hmi/i.test(o.name))out.push(o.name);});
  return out.slice(0,80).join('\n');
});
console.log('=== 关键词部件 ===\n'+names);
await b.close();server.close();})();
