const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9137,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9137/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async()=>{
  const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
  v.setAnimationPlaying(false);
  const g=v.root.getObjectByName('RIG_J2');
  const rows=[];
  for(const c of g.children){
    if(c === v.root.getObjectByName('RIG_J3')) { rows.push({n:'RIG_J3',grp:true}); continue; }
    if(!c.isMesh) { rows.push({n:c.name,grp:true}); continue; }
    const bb=new THREE.Box3().setFromObject(c);
    const s=bb.getSize(new THREE.Vector3());
    rows.push({n:c.name,min:[+bb.min.x.toFixed(2),+bb.min.y.toFixed(2),+bb.min.z.toFixed(2)],max:[+bb.max.x.toFixed(2),+bb.max.y.toFixed(2),+bb.max.z.toFixed(2)],s:[+s.x.toFixed(3),+s.y.toFixed(3),+s.z.toFixed(3)],tri:c.geometry.attributes.position.count/3});
  }
  const j1=v.root.getObjectByName('RIG_J1'), j2=v.root.getObjectByName('RIG_J2');
  return {rows, j1:[j1.position.x,j1.position.y,j1.position.z].map(x=>+x.toFixed(3)), j2:[j2.position.x,j2.position.y,j2.position.z].map(x=>+x.toFixed(3))};
});
console.log('J1 pos', out.j1, 'J2 pos', out.j2);
for(const r of out.rows) console.log(r.grp?'GRP  '+r.n : (r.n.padEnd(16)+' tri='+String(r.tri).padEnd(6)+' size='+r.s.join('x')+'  y='+r.min[1]+'~'+r.max[1]+'  x='+r.min[0]+'~'+r.max[0]+'  z='+r.min[2]+'~'+r.max[2]));
await b.close();server.close();})();
