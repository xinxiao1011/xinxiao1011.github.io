const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9232,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:800});
await pg.goto('http://127.0.0.1:9232/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,500));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(4),L=[];
  const cells=[['X-0.0802',-0.0802],['X+0.1107',0.1107],['X+0.3004',0.3004]];
  const rc=new THREE.Raycaster();
  const targets=[]; v.scene.traverse(o=>{if(o.isMesh&&o.visible)targets.push(o);});
  for(const [nm,x] of cells){
    L.push('=== 格 '+nm+' (z=-1.2356) 竖直向下射线 ===');
    rc.set(new THREE.Vector3(x,3.4,-1.2356), new THREE.Vector3(0,-1,0));
    const hits=rc.intersectObjects(targets,false).slice(0,6);
    hits.forEach(h=>L.push('   y='+f(h.point.y)+'  '+(h.object.name||'?').padEnd(18)+' mat='+(h.object.material&&h.object.material.color?'#'+h.object.material.color.getHexString():'-')));
    if(!hits.length)L.push('   (无命中)');
  }
  // 也打印这些格子附近 2.18 以上的所有几何顶点高度分布（找方块）
  return L.join('\n');
}));
await b.close();server.close();})();
