// OBB 法找“并排两块长条板”：按局部包围盒三向实际边长 + 长轴方向
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
await new Promise(r=>server.listen(9163,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9163/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const res=await pg.evaluate(()=>{
  const v=window.__twin,k=1/(v.normalizeScale||1);
  const all=[];
  v.root.traverse(o=>{
    if(!o.isMesh||!o.geometry) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,e=o.matrixWorld.elements;
    const ax=[[e[0],e[1],e[2]],[e[4],e[5],e[6]],[e[8],e[9],e[10]]].map(a=>{const L=Math.hypot(...a);return [a[0]/L,a[1]/L,a[2]/L,L];});
    const len=[(bb.max.x-bb.min.x)*ax[0][3]*k,(bb.max.y-bb.min.y)*ax[1][3]*k,(bb.max.z-bb.min.z)*ax[2][3]*k];
    const lc=[(bb.min.x+bb.max.x)/2,(bb.min.y+bb.max.y)/2,(bb.min.z+bb.max.z)/2];
    const c=[0,1,2].map(i=>e[i]*lc[0]+e[4+i]*lc[1]+e[8+i]*lc[2]+e[12+i]).map(x=>x*k);
    // 丢掉最短边，取长边方向
    const order=[0,1,2].sort((p,q)=>len[q]-len[p]);
    all.push({n:o.name,len:len.map(x=>+x.toFixed(3)),c:c.map(x=>+x.toFixed(3)),
      long:ax[order[0]].slice(0,3).map(x=>+x.toFixed(2)), up:ax[order[2]].slice(0,3).map(x=>+x.toFixed(2))});
  });
  // 长条板：最长 >= 0.2，长/宽 >= 2.2，厚 <= 0.35×宽
  const flat=all.filter(r=>{const s=[...r.len].sort((a,b)=>b-a);return s[0]>=0.20&&s[0]/s[1]>=2.2&&s[2]<=s[1]*0.4;});
  const pairs=[];
  for(let i=0;i<flat.length;i++)for(let j=i+1;j<flat.length;j++){
    const A=flat[i],B=flat[j];
    const dA=[...A.len].sort((a,b)=>b-a), dB=[...B.len].sort((a,b)=>b-a);
    if(Math.abs(dA[0]-dB[0])>0.02||Math.abs(dA[1]-dB[1])>0.02||Math.abs(dA[2]-dB[2])>0.02) continue;
    const dot=Math.abs(A.long[0]*B.long[0]+A.long[1]*B.long[1]+A.long[2]*B.long[2]);
    if(dot<0.985) continue;                              // 长轴平行
    const dx=B.c[0]-A.c[0], dy=B.c[1]-A.c[1], dz=B.c[2]-A.c[2];
    const along=dx*A.long[0]+dy*A.long[1]+dz*A.long[2];
    const ox=dx-along*A.long[0], oy=dy-along*A.long[1], oz=dz-along*A.long[2];
    const off=Math.hypot(ox,oy,oz);
    const gap=off-dA[1];
    if(gap<0.003||gap>0.25) continue;
    if(Math.abs(along)>dA[0]*0.6) continue;
    if(Math.abs(dy)>0.03) continue;
    pairs.push({a:A.n,b:B.n,gap:+gap.toFixed(3),off:+off.toFixed(3),len:dA.map(x=>+x.toFixed(3)),cA:A.c,cB:B.c,along:+along.toFixed(3)});
  }
  pairs.sort((p,q)=>p.gap-q.gap); return {n:flat.length,flat:flat.map(r=>r.n+' '+r.len.join('x')+' c'+r.c.join(',')),pairs};
  return {n:flat.length,pairs};
});
console.log('长条板件',res.n); for(const f of res.flat) console.log('  ',f); console.log('候选对',res.pairs.length);
for(const p of res.pairs.slice(0,25)) console.log(`${p.a} + ${p.b}  缝${(p.gap*1000).toFixed(0)}mm 尺寸${p.len.join('x')}  错位${(p.along*1000).toFixed(0)}mm\n   A(${p.cA}) B(${p.cB})`);
await b.close();server.close();
})();
