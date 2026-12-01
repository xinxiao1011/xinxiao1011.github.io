// 检查 HMI_PANEL 是否存在于场景、其位置/朝向/子节点可见性
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9196,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:800});
await pg.goto('http://127.0.0.1:9196/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const out=await pg.evaluate(()=>{
  const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const panel=v.scene.getObjectByName('HMI_PANEL');
  L.push('hmiPanel prop='+(v.hmiPanel? 'yes':'no'));
  L.push('HMI_PANEL in scene='+(panel? 'yes':'no'));
  if(panel){
    panel.updateWorldMatrix(true,false);
    const p=panel.position; const q=panel.quaternion;
    L.push(`position=(${f(p.x)},${f(p.y)},${f(p.z)})`);
    L.push(`quaternion=(${f(q.x)},${f(q.y)},${f(q.z)},${f(q.w)})`);
    // 世界位置
    const wp=new (window.__THREE.Vector3)(); panel.getWorldPosition(wp);
    L.push(`worldPos=(${f(wp.x)},${f(wp.y)},${f(wp.z)})`);
    // 子节点
    const kids=[]; panel.traverse(o=>{ kids.push(`${o.name||o.type}:${o.type} visible=${o.visible}`); });
    L.push('children:/n  '+kids.join('\n  '));
    // 世界包围盒
    const bb=new (window.__THREE.Box3)().setFromObject(panel);
    L.push(`worldBB center=(${f((bb.min.x+bb.max.x)/2)},${f((bb.min.y+bb.max.y)/2)},${f((bb.min.z+bb.max.z)/2)}) size=(${f(bb.max.x-bb.min.x)},${f(bb.max.y-bb.min.y)},${f(bb.max.z-bb.min.z)})`);
    L.push(`_hmiBtns count=${(v._hmiBtns||[]).length}`);
    L.push(`_hmiCv='${v._hmiCv? 'yes':'no'}'`);
    // 相机当前位置
    L.push(`camera pos=(${f(v.camera.position.x)},${f(v.camera.position.y)},${f(v.camera.position.z)})`);
  }
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
