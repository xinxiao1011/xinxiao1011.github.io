// pano_3 机位像素拾取（多像素 + 返回 bbox）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const P=JSON.parse(process.argv[2]), T=JSON.parse(process.argv[3]), PTS=JSON.parse(process.argv[4]);
(async()=>{
await new Promise(r=>server.listen(9189,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1500,height:1150});
await pg.goto('http://127.0.0.1:9189/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{window.__twin.setAutoRotate(false);window.__twin.toggleLabels(false);});
await pg.evaluate((p,t)=>{const v=window.__twin;v.camera.position.set(p[0],p[1],p[2]);v.controls.target.set(t[0],t[1],t[2]);v.controls.update();v.camera.updateMatrixWorld(true);},P,T);
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async (PTS)=>{
  const THREE=await import('./lib/three.module.min.js');
  const v=window.__twin;
  const list=[]; v.root.traverse(o=>{ if(o.isMesh&&!o.userData.isBatch) list.push(o); });
  const el=v.renderer.domElement,W=el.clientWidth,H=el.clientHeight;
  const res=[];
  for(const [x,y] of PTS){
    const ndc=new THREE.Vector2((x/W)*2-1, -(y/H)*2+1);
    const rc=new THREE.Raycaster(); rc.setFromCamera(ndc,v.camera);
    const hits=rc.intersectObjects(list,false).slice(0,3);
    res.push({px:[x,y],hits:hits.map(h=>({n:(h.object.name||'(anon)')+'#'+h.object.uuid.slice(0,4),d:+h.distance.toFixed(3),p:[+h.point.x.toFixed(3),+h.point.y.toFixed(3),+h.point.z.toFixed(3)]}))});
  }
  return {W,H,res};
},PTS);
console.log('canvas',out.W+'x'+out.H);
for(const r of out.res) console.log(r.px.join(',')+' → '+(r.hits.map(h=>`${h.n}@${h.d}m(${h.p.join(',')})`).join(' | ')||'miss'));
await b.close();server.close();
})();
