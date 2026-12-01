// 顶端视：给画布像素，按“投影屏幕距离”找最近的零件
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const PX=[[+process.argv[2],+process.argv[3]],[+process.argv[4]||0,+process.argv[5]||0]].filter(p=>p[0]>0);
(async()=>{
await new Promise(r=>server.listen(9169,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1100});
await pg.goto('http://127.0.0.1:9169/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>window.__twin.toggleLabels(false));
await pg.evaluate(()=>{const v=window.__twin;v.camera.position.set(0,9,0.02);v.controls.target.set(0,1.0,0);v.controls.update();v.camera.updateMatrixWorld(true);});
await new Promise(r=>setTimeout(r,500));
const res=await pg.evaluate((PX)=>{
  const v=window.__twin,el=v.renderer.domElement,W=el.clientWidth,H=el.clientHeight;
  const vv=v.camera.position.clone();
  const xf=(m,p)=>{const q=m.elements;return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12],q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13],q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]];};
  const all=[];
  v.root.traverse(o=>{
    if(!o.isMesh||!o.geometry) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++) pts.push(xf(o.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))), mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
    const c=[(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2];
    vv.set(c[0],c[1],c[2]).project(v.camera);
    const sx=(vv.x*.5+.5)*W, sy=(-vv.y*.5+.5)*H;
    all.push({n:o.name,px:[Math.round(sx),Math.round(sy)],s:[(mx[0]-mn[0])*1000,(mx[1]-mn[1])*1000,(mx[2]-mn[2])*1000].map(Math.round),y:[+mn[1].toFixed(2),+mx[1].toFixed(2)],c:c.map(x=>+x.toFixed(2))});
  });
  const out=[];
  for(const P of PX){
    const near=all.map(r=>({...r,d:Math.hypot(r.px[0]-P[0],r.px[1]-P[1])})).sort((a,b)=>a.d-b.d).slice(0,6);
    out.push({P,near});
  }
  return {W,H,out};
},PX);
console.log('canvas',res.W+'x'+res.H);
for(const g of res.out){
  console.log('像素',g.P.join(','));
  for(const r of g.near) console.log(`   ${String(r.d).padStart(5)}px  ${String(r.s[0]).padStart(5)}x${String(r.s[1]).padStart(4)}x${String(r.s[2]).padStart(5)}  y${r.y[0]}~${r.y[1]}  c(${r.c})  ${r.n}`);
}
await b.close();server.close();
})();
