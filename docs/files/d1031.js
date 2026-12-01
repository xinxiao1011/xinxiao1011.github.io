const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9231,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:800});
await pg.goto('http://127.0.0.1:9231/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,500));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(4),L=[];
  const inRegion=bb=>bb.max.x>-0.55&&bb.min.x<0.68&&bb.max.z>-1.85&&bb.min.z<-0.60&&bb.max.y>2.00&&bb.min.y<2.55;
  const list=[];
  v.scene.traverse(o=>{
    if(!o.isMesh||!o.geometry) return;
    const bb=new THREE.Box3().setFromObject(o);
    if(bb.isEmpty()) return;
    if(!inRegion(bb)) return;
    const s=bb.getSize(new THREE.Vector3()), c=bb.getCenter(new THREE.Vector3());
    list.push({n:o.name,c,s});
  });
  list.sort((a,b)=>a.c.x-b.c.x);
  L.push('区域内 mesh 数='+list.length);
  list.forEach(o=>L.push(o.n.padEnd(20)+' c=('+f(o.c.x)+','+f(o.c.y)+','+f(o.c.z)+') size='+f(o.s.x*1000)+'x'+f(o.s.y*1000)+'x'+f(o.s.z*1000)+'mm'));
  // 投影：默认相机
  const rc=v.renderer.domElement.getBoundingClientRect();
  const proj=p=>{const q=p.clone().project(v.camera);return [Math.round(rc.left+(q.x*.5+.5)*rc.width),Math.round(rc.top+(-q.y*.5+.5)*rc.height)];};
  L.push('--- 默认相机投影(仅盒子候选) ---');
  list.filter(o=>o.c.y>2.10||o.n.indexOf('补_')>=0).forEach(o=>{const p=proj(o.c);L.push(o.n.padEnd(20)+' screen x='+p[0]+' y='+p[1]);});
  L.push('camera=('+f(v.camera.position.x)+','+f(v.camera.position.y)+','+f(v.camera.position.z)+')');
  return L.join('\n');
}));
await b.close();server.close();})();
