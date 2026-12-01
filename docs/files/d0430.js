// 找“近似立方箱体”（三向尺寸都在 240~340mm）以及“方形薄板”（两向 250~420，厚<60）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
await new Promise(r=>server.listen(9187,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9187/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const rows=await pg.evaluate(()=>{
  const v=window.__twin;
  const xf=(m,p)=>{const q=m.elements;return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12],q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13],q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]];};
  const out=[];
  v.root.traverse(o=>{
    if(!o.isMesh||!o.geometry||!o.name) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++)pts.push(xf(o.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))),mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
    const s=[(mx[0]-mn[0])*1000,(mx[1]-mn[1])*1000,(mx[2]-mn[2])*1000].map(Math.round);
    const sorted=[...s].sort((a,b)=>b-a);
    const boxish = sorted[2]>=240 && sorted[0]<=340 && sorted[1]<=340;
    const srt=[...s].sort((a,b)=>a-b);
    const plate = srt[0]<=60 && srt[1]>=250 && srt[2]>=250 && srt[2]<=440;
    if(!boxish&&!plate) return;
    out.push({n:o.name,kind:boxish?'BOX':'PLATE',s,y:[+mn[1].toFixed(2),+mx[1].toFixed(2)],c:[+((mn[0]+mx[0])/2).toFixed(2),+((mn[2]+mx[2])/2).toFixed(2)]});
  });
  out.sort((a,b)=>a.n.localeCompare(b.n,undefined,{numeric:true}));
  return out;
});
for(const r of rows) console.log(`${r.kind.padEnd(5)} ${String(r.s[0]).padStart(5)}x${String(r.s[1]).padStart(4)}x${String(r.s[2]).padStart(5)}  y${r.y[0]}~${r.y[1]}  c(${r.c})  ${r.n}`);
await b.close();server.close();
})();
