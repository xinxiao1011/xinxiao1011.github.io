// 同族搜索：厚≈47±8mm 且 宽≈190±25mm 的所有件（滑桥候选条料）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
await new Promise(r=>server.listen(9166,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9166/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const rows=await pg.evaluate(()=>{
  const v=window.__twin;
  const xf=(m,p)=>{const e=m.elements;return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12],e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13],e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]];};
  const out=[];
  v.root.traverse(o=>{
    if(!o.isMesh||!o.geometry) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++) pts.push(xf(o.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))), mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
    const s=[(mx[0]-mn[0])*1000,(mx[1]-mn[1])*1000,(mx[2]-mn[2])*1000];
    const T=Math.min(s[0],s[1],s[2]);
    if(T<39||T>58) return;                                  // 厚 ~47
    const mid=s.filter(x=>x>T+5);
    if(!mid.length) return;
    if(Math.abs(Math.min(...mid)-190)>28) return;            // 宽 ~190
    out.push({n:o.name,s:s.map(x=>Math.round(x)),y:[+mn[1].toFixed(2),+mx[1].toFixed(2)],c:[+((mn[0]+mx[0])/2).toFixed(2),+((mn[2]+mx[2])/2).toFixed(2)]});
  });
  out.sort((a,b)=>Math.max(...b.s)-Math.max(...a.s));
  return out;
});
console.log('同族件',rows.length);
for(const r of rows) console.log(`${String(r.s[0]).padStart(5)}x${String(r.s[1]).padStart(4)}x${String(r.s[2]).padStart(5)}  y${r.y[0]}~${r.y[1]}  c(${r.c})  ${r.n}`);
await b.close();server.close();
})();
