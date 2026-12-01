const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9256,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:800,height:600});
await pg.goto('http://127.0.0.1:9256/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,300));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(4),L=[];
  const fa=v.flowAction;
  fa.trigger();
  fa.setToolMounted(true);
  fa.setGripMounted(true);
  fa.setGrip(1);
  fa.setPose({j1:0.8901,j2:0.9660,j3:-0.2760,j5:0.8808});
  v.root.updateMatrixWorld(true);
  const T=fa.tool;
  const ws=new THREE.Vector3(); T.getWorldScale(ws);
  L.push('tool.scale=('+f(T.scale.x)+','+f(T.scale.y)+','+f(T.scale.z)+')  worldScale=('+f(ws.x)+','+f(ws.y)+','+f(ws.z)+')');
  L.push('tool.localPos=('+f(T.position.x)+','+f(T.position.y)+','+f(T.position.z)+')');
  const j6=v.root.getObjectByName('RIG_J6');
  const j6s=new THREE.Vector3(); j6.getWorldScale(j6s);
  L.push('J6 worldScale=('+f(j6s.x)+','+f(j6s.y)+','+f(j6s.z)+')  toolHeld='+fa.toolHeld+' grip='+fa.toolGrip);
  for(const j of fa.jaws){
    const pad=j.jaw.children[1];
    const c=new THREE.Box3().setFromObject(pad);
    L.push(j.jaw.name+' jaw.x='+f(j.jaw.position.x)+'  pad世界 x['+f(c.min.x)+','+f(c.max.x)+'] 宽='+f((c.max.x-c.min.x)*1000)+'mm');
  }
  const bx=new THREE.Box3().setFromObject(fa.box);
  L.push('box x['+f(bx.min.x)+','+f(bx.max.x)+']  中心 '+f((bx.min.x+bx.max.x)/2));
  return L.join('\n');
}));
await b.close();server.close();})();
