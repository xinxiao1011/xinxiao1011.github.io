// 宽松配对：同footprint(±30mm)、缝20~140mm、首尾错位<40%、高度差<60mm
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
await new Promise(r=>server.listen(9171,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9171/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const pairs=await pg.evaluate(()=>{
  const v=window.__twin;
  const xf=(m,p)=>{const q=m.elements;return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12],q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13],q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]];};
  const all=[];
  v.root.traverse(o=>{
    if(!o.isMesh||!o.geometry||!o.name) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++) pts.push(xf(o.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))), mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
    const s=[(mx[0]-mn[0])*1000,(mx[1]-mn[1])*1000,(mx[2]-mn[2])*1000];
    if(Math.max(...s)<180) return;
    all.push({n:o.name,s,c:[(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2],mn,mx});
  });
  const out=[];
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
    const A=all[i],B=all[j];
    const dxz=[Math.abs(A.s[0]-B.s[0]),Math.abs(A.s[2]-B.s[2])];
    const flip=[Math.abs(A.s[0]-B.s[2]),Math.abs(A.s[2]-B.s[0])];
    let ax;
    if(dxz[0]<30&&dxz[1]<30) ax='same'; else if(flip[0]<30&&flip[1]<30) ax='rot90'; else continue;
    if(Math.abs(A.mn[1]-B.mn[1])>0.06) continue;
    // 并排：沿较小的一边分开
    const useX = (ax==='same'? A.s[0]<A.s[2] : A.s[0]>A.s[2]) ? 'x':'z';
    const wA = useX==='x'? A.s[0]:A.s[2], wB = useX==='x'? B.s[2]:B.s[0];
    const dPerp = useX==='x'? Math.abs(A.c[0]-B.c[0]) : Math.abs(A.c[2]-B.c[2]);
    const dAlo  = useX==='x'? Math.abs(A.c[2]-B.c[2]) : Math.abs(A.c[0]-B.c[0]);
    const wid=(wA+wB)/2/1000;
    const gap=dPerp-wid;
    if(gap<0.015||gap>0.15) continue;
    const aloLen=(useX==='x'? Math.max(A.s[2],B.s[2]) : Math.max(A.s[0],B.s[0]))/1000;
    if(dAlo>aloLen*0.4) continue;
    out.push({a:A.n,b:B.n,ax,gap:+gap.toFixed(3),s:A.s.map(Math.round),y:[+A.mn[1].toFixed(2),+A.mx[1].toFixed(2)],cA:A.c.map(x=>+x.toFixed(2)),cB:B.c.map(x=>+x.toFixed(2))});
  }
  out.sort((p,q)=>Math.max(...q.s)-Math.max(...p.s));
  return out;
});
console.log('候选',pairs.length);
for(const p of pairs) console.log(`${p.a} + ${p.b} [${p.ax}] 缝${(p.gap*1000).toFixed(0)}mm  ${p.s.join('x')}  y${p.y[0]}~${p.y[1]}  A(${p.cA}) B(${p.cB})`);
await b.close();server.close();
})();
