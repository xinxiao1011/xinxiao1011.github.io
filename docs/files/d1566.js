// 指定机位 + 像素 → 最近零件（按投影屏幕距离）
// node px2part2.js PX PY CX CY CZ TX TY TZ
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const PX=[+process.argv[2],+process.argv[3]];
const CP=[+process.argv[4],+process.argv[5],+process.argv[6]];
const TG=[+process.argv[7],+process.argv[8],+process.argv[9]];
(async()=>{
await new Promise(r=>server.listen(9178,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9178/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>window.__twin.toggleLabels(false));
await pg.evaluate((p,t)=>{const v=window.__twin;v.camera.position.set(p[0],p[1],p[2]);v.controls.target.set(t[0],t[1],t[2]);v.controls.update();v.camera.updateMatrixWorld(true);},CP,TG);
await new Promise(r=>setTimeout(r,600));
const rows=await pg.evaluate((PX)=>{
  const v=window.__twin,el=v.renderer.domElement,W=el.clientWidth,H=el.clientHeight,vv=v.camera.position.clone();
  const xf=(m,p)=>{const q=m.elements;return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12],q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13],q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]];};
  const rows=[];
  v.root.traverse(o=>{
    if(!o.isMesh||!o.geometry||!o.name) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++) pts.push(xf(o.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))), mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
    const c=[(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2];
    // 屏幕包围盒 + 中心
    let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,ok=true;
    for(const p of pts){vv.set(p[0],p[1],p[2]).project(v.camera); if(vv.z>1){ok=false;break;} const sx=(vv.x*.5+.5)*W, sy=(-vv.y*.5+.5)*H; x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy);}
    if(!ok) return;
    const inside = PX[0]>=x0&&PX[0]<=x1&&PX[1]>=y0&&PX[1]<=y1;
    const d=Math.hypot((x0+x1)/2-PX[0],(y0+y1)/2-PX[1]);
    rows.push({n:o.name,inside,d:Math.round(d),box:[Math.round(x0),Math.round(y0),Math.round(x1),Math.round(y1)],
      s:[(mx[0]-mn[0])*1000,(mx[1]-mn[1])*1000,(mx[2]-mn[2])*1000].map(Math.round),y:[+mn[1].toFixed(2),+mx[1].toFixed(2)],c:c.map(x=>+x.toFixed(2))});
  });
  rows.sort((a,b)=>(b.inside-a.inside)||(a.d-b.d));
  return rows.slice(0,10);
},PX);
console.log('像素',PX.join(','),'机位',CP.join(','),'→',TG.join(','));
for(const r of rows) console.log(`  ${r.inside?'IN ':'   '} d${String(r.d).padStart(4)}  ${r.s.join('x')}  y${r.y[0]}~${r.y[1]}  c(${r.c})  ${r.n}`);
await b.close();server.close();
})();
