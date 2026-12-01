// 列出台面上贴着放的零件（y0 落在台面顶附近），按平面尺寸降序
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
await new Promise(r=>server.listen(9165,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9165/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const res=await pg.evaluate(()=>{
  const v=window.__twin;
  const xf=(m,p)=>{const e=m.elements;return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12],e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13],e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]];};
  const rows=[];
  v.root.traverse(o=>{
    if(!o.isMesh||!o.geometry) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++) pts.push(xf(o.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))), mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
    rows.push({n:o.name,s:[mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]],mn,mx});
  });
  // 台面顶面高度：取所有零件 y0 的众数附近（用 台面03 顶部 - 0.0?）—— 直接找 0.6~1.8 内的分布
  return rows.filter(r=>r.mn[1]>1.5&&r.mn[1]<1.75).map(r=>({n:r.n,s:r.s.map(x=>+(x*1000).toFixed(0)),y0:+r.mn[1].toFixed(3),y1:+r.mx[1].toFixed(3),
    c:[+((r.mn[0]+r.mx[0])/2).toFixed(2),+((r.mn[2]+r.mx[2])/2).toFixed(2)]}))
    .sort((a,b)=>Math.max(b.s[0],b.s[2])-Math.max(a.s[0],a.s[2]));
});
console.log('贴台面件',res.length);
for(const r of res) console.log(`${String(r.s[0]).padStart(5)}x${String(r.s[1]).padStart(4)}x${String(r.s[2]).padStart(5)}  y${r.y0}~${r.y1}  c(${r.c})  ${r.n}`);
await b.close();server.close();
})();
