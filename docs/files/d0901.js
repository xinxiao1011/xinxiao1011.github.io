const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
await new Promise(r=>server.listen(9156,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9156/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,1200));
const res=await pg.evaluate(()=>{
  const t=window.__twin;
  const L=t.labels.find(x=>x.spec.text.includes('井升'));
  const me=L.mesh.matrixWorld.elements, bb=L.bb;
  const wc=[];
  for(const X of [bb.min.x,bb.max.x])for(const Y of [bb.min.y,bb.max.y])for(const Z of [bb.min.z,bb.max.z]){
    wc.push([me[0]*X+me[4]*Y+me[8]*Z+me[12], me[1]*X+me[5]*Y+me[9]*Z+me[13], me[2]*X+me[6]*Y+me[10]*Z+me[14]]);
  }
  const mn=[Math.min(...wc.map(p=>p[0])),Math.min(...wc.map(p=>p[1])),Math.min(...wc.map(p=>p[2]))];
  const mx=[Math.max(...wc.map(p=>p[0])),Math.max(...wc.map(p=>p[1])),Math.max(...wc.map(p=>p[2]))];
  const pad=0.55;
  const X0=mn[0]-pad,X1=mx[0]+pad,Y0=mn[1]-pad,Y1=mx[1]+pad,Z0=mn[2]-pad,Z1=mx[2]+pad;
  const out=[];
  t.root.traverse(o=>{
    if(!o.isMesh||!o.geometry||!o.name) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const g=o.geometry.boundingBox, e=o.matrixWorld.elements;
    const p=[];
    for(const X of [g.min.x,g.max.x])for(const Y of [g.min.y,g.max.y])for(const Z of [g.min.z,g.max.z]){
      p.push([e[0]*X+e[4]*Y+e[8]*Z+e[12], e[1]*X+e[5]*Y+e[9]*Z+e[13], e[2]*X+e[6]*Y+e[10]*Z+e[14]]);
    }
    const b0=[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.min(...p.map(q=>q[2]))];
    const b1=[Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1])),Math.max(...p.map(q=>q[2]))];
    if(b1[0]<X0||b0[0]>X1||b1[1]<Y0||b0[1]>Y1||b1[2]<Z0||b0[2]>Z1) return;
    const d=Math.hypot((b0[0]+b1[0])/2-(mn[0]+mx[0])/2,(b0[2]+b1[2])/2-(mn[2]+mx[2])/2);
    out.push({n:o.name,d,size:[b1[0]-b0[0],b1[1]-b0[1],b1[2]-b0[2]],y:[b0[1],b1[1]],c:[(b0[0]+b1[0])/2,(b0[2]+b1[2])/2]});
  });
  out.sort((a,b)=>a.d-b.d);
  return {wbox:[mn.map(v=>+v.toFixed(3)),mx.map(v=>+v.toFixed(3))],rows:out.map(r=>({n:r.n,d:+r.d.toFixed(2),s:r.size.map(v=>+v.toFixed(3)),y:r.y.map(v=>+v.toFixed(3)),c:r.c.map(v=>+v.toFixed(3))}))};
});
console.log('工装13 世界盒', JSON.stringify(res.wbox));
for(const r of res.rows) console.log(`${String(r.d).padStart(5)} ${r.s[0].toFixed(3)}x${r.s[1].toFixed(3)}x${r.s[2].toFixed(3)}  y=${r.y[0]}~${r.y[1]}  (${r.c[0]},${r.c[1]})  ${r.n}`);
await b.close();server.close();
})();
