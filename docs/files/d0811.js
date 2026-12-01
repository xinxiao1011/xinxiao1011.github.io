const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9133,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9133/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async()=>{
  const v=window.__twin;
  const names=['工作台_工装04','机械臂_大臂02','机械臂_大臂01','机械臂_前臂02','补_夹爪_蓝色本体'];
  const rigs=['RIG_J1','RIG_J2','RIG_J3'];
  const snap=()=>{
    v.scene.updateMatrixWorld(true);
    const rec={anim:null,items:{},rigs:{}};
    for(const n of names){const o=v.root.getObjectByName(n);if(!o)continue;
      const p=new (v.camera.position.constructor)();o.getWorldPosition(p);
      rec.items[n]=[+p.x.toFixed(3),+p.y.toFixed(3),+p.z.toFixed(3)];}
    for(const r of rigs){const o=v.root.getObjectByName(r);if(!o)continue;
      const p=new (v.camera.position.constructor)();o.getWorldPosition(p);
      rec.rigs[r]=[+p.x.toFixed(3),+p.y.toFixed(3),+p.z.toFixed(3)];}
    rec.anim=v.mixer?+v.mixer.time.toFixed(2):null;
    return rec;
  };
  const frames=[];
  v.setAutoRotate&&v.setAutoRotate(false);
  for(let i=0;i<6;i++){frames.push(snap());await new Promise(r=>setTimeout(r,220));}
  return frames;
});
for(const f of out){
  console.log('t='+f.anim, JSON.stringify(f.rigs));
  console.log('    底座', f.items['工作台_工装04'], '大臂02', f.items['机械臂_大臂02'], '大臂01', f.items['机械臂_大臂01']);
}
await b.close();server.close();})();
