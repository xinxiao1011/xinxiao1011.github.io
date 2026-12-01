// 查询指定零件的世界 bbox / 尺寸 / 中心
// node pinfo.js 工作台_工装53,工作台_工装54
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const NAMES=(process.argv[2]||'').split(',').filter(Boolean);
(async()=>{
await new Promise(r=>server.listen(9192,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9192/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,600));
const out=await pg.evaluate((NAMES)=>{
  const v=window.__twin,res=[];
  const xf=(m,p)=>{const q=m.elements;return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12],q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13],q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]];};
  for(const n of NAMES){
    const t=v.root.getObjectByName(n);
    if(!t){res.push({n,miss:true});continue;}
    if(!t.geometry.boundingBox) t.geometry.computeBoundingBox();
    const bb=t.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++)pts.push(xf(t.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))),mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
    res.push({n,mn:mn.map(x=>+x.toFixed(3)),mx:mx.map(x=>+x.toFixed(3)),s:[0,1,2].map(a=>Math.round((mx[a]-mn[a])*1000)),c:[0,1,2].map(a=>+((mn[a]+mx[a])/2).toFixed(3))});
  }
  return res;
},NAMES);
for(const r of out){
  if(r.miss){console.log(r.n,'缺失');continue;}
  console.log(`${r.n}  ${r.s.join(' x ')} mm  c(${r.c.join(', ')})  x[${r.mn[0]}~${r.mx[0]}] y[${r.mn[1]}~${r.mx[1]}] z[${r.mn[2]}~${r.mx[2]}]`);
}
await b.close();server.close();
})();
