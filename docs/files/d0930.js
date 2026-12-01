const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9184,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:850});
await pg.goto('http://127.0.0.1:9184/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE; const v=window.__twin; const L=[]; const f=n=>(+n).toFixed(4);
  const panel=v.beltPanel;
  if(!panel){return 'NO PANEL';}
  L.push('valid='+panel.valid);
  if(panel.mesh){
    const m=panel.mesh;
    L.push('mesh.visible='+m.visible);
    L.push('mesh.position=('+f(m.position.x)+','+f(m.position.y)+','+f(m.position.z)+')');
    const q=m.quaternion;
    L.push('mesh.quaternion=('+f(q.x)+','+f(q.y)+','+f(q.z)+','+f(q.w)+')');
    L.push('mesh in scene='+(m.parent===v.scene));
    L.push('mesh in meshes='+(v.meshes.includes(m)));
    L.push('mesh.parent='+(m.parent?m.parent.type:'null'));
    // 世界包围盒
    m.updateWorldMatrix(true,false);
    const bb=new THREE.Box3().setFromObject(m);
    L.push('worldBB.min=('+f(bb.min.x)+','+f(bb.min.y)+','+f(bb.min.z)+')');
    L.push('worldBB.max=('+f(bb.max.x)+','+f(bb.max.y)+','+f(bb.max.z)+')');
    // 面板世界法线
    const n=new THREE.Vector3(0,0,1).transformDirection(m.matrixWorld);
    L.push('panel world normal=('+f(n.x)+','+f(n.y)+','+f(n.z)+')');
  }
  if(panel.slope){
    const s=panel.slope;
    L.push('slope.center=('+f(s.center.x)+','+f(s.center.y)+','+f(s.center.z)+')');
    L.push('slope.normal=('+f(s.normal.x)+','+f(s.normal.y)+','+f(s.normal.z)+')');
    L.push('slope.up=('+f(s.up.x)+','+f(s.up.y)+','+f(s.up.z)+')');
    L.push('slope.right=('+f(s.right.x)+','+f(s.right.y)+','+f(s.right.z)+')');
    L.push('slope.w='+f(s.w)+' h='+f(s.h));
  }
  // 检查 mesh 是否真的在渲染列表里可见（材质/纹理）
  if(panel.mesh){
    const mat=panel.mesh.material;
    L.push('material type='+mat.type+' visible='+mat.visible+' map='+(!!mat.map));
  }
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
