const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/Desktop/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9199,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:600,height:400});
await pg.goto('http://127.0.0.1:9199/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(async()=>{
  const THREE=await import('/lib/three.module.min.js');
  const v=window.__twin; const rows=[];
  v.scene.traverse(o=>{
    if(!o.isMesh) return;
    if(/^BATCH_/.test(o.name)) return;
    const bb=new THREE.Box3().setFromObject(o);
    const s=bb.getSize(new THREE.Vector3()), c=bb.getCenter(new THREE.Vector3());
    rows.push({n:o.name||'-', c:[c.x,c.y,c.z].map(x=>+x.toFixed(3)), s:[s.x,s.y,s.z].map(x=>+x.toFixed(4)),
      vc:o.geometry.attributes.position.count});
  });
  // 竖直细长件：y 是最大边，且 y>=0.09，x/z 都 <=0.09
  const f=rows.filter(r=>r.s[1]>=0.09 && r.s[1]>2.2*r.s[0] && r.s[1]>2.2*r.s[2] && r.s[0]<=0.10 && r.s[2]<=0.10);
  f.sort((a,b)=>b.s[1]-a.s[1]);
  return f.slice(0,40);
});
console.log(out.map(o=>`${(o.n+'                              ').slice(0,30)} c=${o.c.join(',')}  s=${o.s.join(',')}  v=${o.vc}`).join('\n'));
await b.close();server.close();})();
