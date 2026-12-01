// 完整流程端到端验证：跑完 18 段，逐段记录关键状态，最后确认盒子在固定台、夹爪放回
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9194,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1300,height:900});
await pg.goto('http://127.0.0.1:9194/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,600));
const out=await pg.evaluate(()=>{
  const v=window.__twin,a=v.flowAction;const L=[];const f=n=>(+n).toFixed(3);
  const SEGS=[
    [0,'法兰移向夹爪'],[2,'吸取夹爪'],[3,'搬运至盒台'],[5,'夹第三个盒'],
    [6,'夹紧提升'],[7,'搬运至传送带'],[8,'放传送带'],[9,'识别中'],
    [10,'再夹盒'],[12,'搬运至固定台'],[13,'放固定台坑'],[14,'松爪抬升'],
    [15,'返回放置台'],[16,'对准放回'],[17,'放回夹爪']
  ];
  a.trigger();
  let guard=0,lastSeg=-1;
  while(a.active&&guard<8000){
    a.update(1/60);
    if(a.seg!==lastSeg){
      lastSeg=a.seg;
      const s=SEGS.find(x=>x[0]===a.seg);
      if(s)L.push(`seg${String(a.seg).padStart(2,'0')} [${s[1]}] toolHeld=${a.toolHeld} held=${a.held} box=(${f(a.box.position.x)},${f(a.box.position.y)},${f(a.box.position.z)})`);
    }
    guard++;
  }
  // 最终态
  const toolWorld=new (window.__THREE.Box3)().setFromObject(a.tool).getCenter(new (window.__THREE.Vector3)());
  L.push('=== 最终态 ===');
  L.push(`active=${a.active} cycle=${a.cycleCount} toolHeld=${a.toolHeld} held=${a.held}`);
  L.push(`toolWorld=(${f(toolWorld.x)},${f(toolWorld.y)},${f(toolWorld.z)}) toolHome=(${f(a.toolHome.x)},${f(a.toolHome.y)},${f(a.toolHome.z)})`);
  L.push(`box=(${f(a.box.position.x)},${f(a.box.position.y)},${f(a.box.position.z)})`);
  L.push(`tool回到原位=${Math.abs(toolWorld.x-a.toolHome.x)<0.01&&Math.abs(toolWorld.z-a.toolHome.z)<0.01}`);
  L.push(`box在固定台=${Math.abs(a.box.position.x-0.4165)<0.01&&Math.abs(a.box.position.z-0.1233)<0.01}`);
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
