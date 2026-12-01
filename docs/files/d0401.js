// 围绕某零件的环境近景：4 向 + 2 张斜俯视，带全部结构
// node around.js NAME TAG DIST(可选,米)
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const NAME=process.argv[2],TAG=process.argv[3]||'ar',DIST=parseFloat(process.argv[4]||'0');
(async()=>{
await new Promise(r=>server.listen(9185,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:760});
await pg.goto('http://127.0.0.1:9185/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{window.__twin.setAutoRotate(false);window.__twin.toggleLabels(false);});
await new Promise(r=>setTimeout(r,700));
const info=await pg.evaluate((NAME)=>{
  const v=window.__twin,t=v.root.getObjectByName(NAME); if(!t) return null;
  const xf=(m,p)=>{const q=m.elements;return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12],q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13],q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]];};
  if(!t.geometry.boundingBox) t.geometry.computeBoundingBox();
  const bb=t.geometry.boundingBox,pts=[];
  for(let i=0;i<8;i++)pts.push(xf(t.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
  const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))),mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
  return {mn,mx};
},NAME);
if(!info){console.log('missing',NAME);process.exit(1);}
const c=[(info.mn[0]+info.mx[0])/2,(info.mn[1]+info.mx[1])/2,(info.mn[2]+info.mx[2])/2];
const L=Math.max(info.mx[0]-info.mn[0],info.mx[1]-info.mn[1],info.mx[2]-info.mn[2]);
const D=DIST||(L*2.8+0.45);
const clip=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];});
const shot=async(name,pos,tgt)=>{await pg.evaluate((p,t)=>{const v=window.__twin;v.camera.position.set(p[0],p[1],p[2]);v.controls.target.set(t[0],t[1],t[2]);v.controls.update();v.camera.updateMatrixWorld(true);},pos,tgt);await new Promise(r=>setTimeout(r,420));await pg.screenshot({path:'_checks/'+name+'.png',clip:{x:clip[0],y:clip[1],width:clip[2],height:clip[3]}});};
for(let i=0;i<4;i++){
  const a=i*Math.PI/2+Math.PI*0.25;
  await shot(`${TAG}_${i}`,[c[0]+D*Math.sin(a),c[1]+D*0.55,c[2]+D*Math.cos(a)],c);
}
await shot(TAG+'_b',[c[0]-D*0.75,c[1]+D*0.9,c[2]-D*1.0],c);
console.log('ok',TAG,'c',c.map(x=>x.toFixed(2)).join(','),'L',L.toFixed(3),'D',D.toFixed(2));
await b.close();server.close();
})();
