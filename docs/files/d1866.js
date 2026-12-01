// 找“并排的两块长条平板”：扁平(薄) + 细长 + 尺寸一致 + 垂直于长轴并排
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
await new Promise(r=>server.listen(9161,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9161/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const res=await pg.evaluate(()=>{
  const v=window.__twin,k=1/(v.normalizeScale||1);
  const xf=(m,p)=>{const e=m.elements;return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12],e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13],e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]];};
  const all=[];
  v.root.traverse(o=>{
    if(!o.isMesh||!o.geometry) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++) pts.push(xf(o.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))*k), mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a]))*k);
    all.push({n:o.name,s:[mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]],c:[(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2],y:[mn[1],mx[1]]});
  });
  // 扁平长条件：h 最小且 h < 0.3*宽，长 >= 2.5*宽，长 >= 0.25 m
  const flat=all.filter(r=>{
    const [sx,sy,sz]=r.s;
    if(sy>Math.min(sx,sz)*0.45) return false;
    const L=Math.max(sx,sz), W=Math.min(sx,sz);
    return L>=0.25 && L/W>=2.2 && sy<=0.12;
  });
  const out=[];
  for(let i=0;i<flat.length;i++)for(let j=i+1;j<flat.length;j++){
    const A=flat[i],B=flat[j];
    const dsz=Math.abs(A.s[0]-B.s[0])+Math.abs(A.s[1]-B.s[1])+Math.abs(A.s[2]-B.s[2]);
    if(dsz>0.06) continue;                       // 尺寸一致
    if(Math.abs(A.y[0]-B.y[0])>0.03) continue;   // 同高度
    const ax=A.s[0]>=A.s[2]?'x':'z';
    // 并排：垂直于长轴方向的中心距 = 宽 + 缝
    const perp=ax==='x'?[2,0]:[0,2];
    const gap=Math.abs(A.c[perp[0]]-B.c[perp[0]]) - (Math.min(A.s[perp[0]],B.s[perp[0]]));
    const along=Math.abs(A.c[perp[1]]-B.c[perp[1]]);
    if(gap<0.005||gap>0.30) continue;
    if(along>Math.min(A.s[perp[1]],B.s[perp[1]])*0.5) continue;  // 首尾要对齐
    out.push({a:A.n,b:B.n,ax,gap:+gap.toFixed(3),size:A.s.map(x=>+x.toFixed(3)),y:A.y.map(x=>+x.toFixed(3)),cA:A.c.map(x=>+x.toFixed(3)),cB:B.c.map(x=>+x.toFixed(3))});
  }
  return {flat:flat.length,out};
});
console.log('扁平长条件',res.flat,'候选对',res.out.length);
for(const p of res.out) console.log(`${p.a} + ${p.b}  长轴${p.ax} 缝${(p.gap*1000).toFixed(0)}mm  尺寸${p.size.join('x')}  y${p.y[0]}~${p.y[1]}\n   A(${p.cA}) B(${p.cB})`);
await b.close();server.close();
})();
