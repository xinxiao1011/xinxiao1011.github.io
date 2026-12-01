// 三个候选条料近景：沿长轴方向俯视 30°，与用户截图同构
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
await new Promise(r=>server.listen(9167,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9167/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>window.__twin.toggleLabels(false));
await new Promise(r=>setTimeout(r,700));
const names=['工作台_工装42','工作台_工装43','工作台_工装44'];
for(const nm of names){
  const ok=await pg.evaluate((n)=>{
    const v=window.__twin, o=v.root.getObjectByName(n); if(!o) return null;
    const bx=new (o.geometry.boundingBox.constructor)(); // 占位
    return true;
  },nm);
  // 用世界盒求中心 / 长轴
  const box=await pg.evaluate((n)=>{
    const v=window.__twin,o=v.root.getObjectByName(n);
    const xf=(m,p)=>{const e=m.elements;return [e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12],e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13],e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14]];};
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++) pts.push(xf(o.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))), mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
    return {mn,mx};
  },nm);
  const c=[(box.mn[0]+box.mx[0])/2,(box.mn[1]+box.mx[1])/2,(box.mn[2]+box.mx[2])/2];
  const L=Math.max(box.mx[0]-box.mn[0],box.mx[2]-box.mn[2]);
  // 长轴若 x 向则沿 -x 看回来，否则沿 -z
  const alongX=(box.mx[0]-box.mn[0])>(box.mx[2]-box.mn[2]);
  const D=L*1.05+0.35, E=Math.PI*0.34;
  const pos=alongX?[c[0]-D*Math.cos(E),box.mx[1]+D*Math.sin(E),c[2]+D*0.12]:[c[0]+D*0.12,box.mx[1]+D*Math.sin(E),c[2]-D*Math.cos(E)];
  await pg.evaluate((p,t)=>{const v=window.__twin;v.camera.position.set(p[0],p[1],p[2]);v.controls.target.set(t[0],t[1],t[2]);v.controls.update();v.camera.updateMatrixWorld(true);},pos,c);
  await new Promise(r=>setTimeout(r,450));
  const rc=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];});await pg.screenshot({path:'_checks/bar_'+nm.slice(-2)+'.png',clip:{x:rc[0],y:rc[1],width:rc[2],height:rc[3]}});
  console.log('shot',nm,c.map(v=>v.toFixed(2)).join(','),'L='+L.toFixed(2));
}
await b.close();server.close();
})();
