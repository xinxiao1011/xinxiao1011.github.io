// 单件隔离 + 环绕4张拼图
// node isolate_ring.js NAME TAG
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const NAME=process.argv[2],TAG=process.argv[3]||'ir';
(async()=>{
await new Promise(r=>server.listen(9105,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9105/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{window.__twin.setAutoRotate(false);window.__twin.toggleLabels(false);});
await new Promise(r=>setTimeout(r,600));
const info=await pg.evaluate((NAME)=>{
  const v=window.__twin,t=v.root.getObjectByName(NAME); if(!t) return null;
  v.scene.traverse(o=>{ if(o.isMesh && o!==t) o.visible=false; });
  t.visible=true;
  const xf=(m,p)=>{const q=m.elements;return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12],q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13],q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]];};
  if(!t.geometry.boundingBox) t.geometry.computeBoundingBox();
  const bb=t.geometry.boundingBox,pts=[];
  for(let i=0;i<8;i++)pts.push(xf(t.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
  const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))),mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
  return {mn,mx};
},NAME);
if(!info){console.log('missing');process.exit(1);}
const c=[(info.mn[0]+info.mx[0])/2,(info.mn[1]+info.mx[1])/2,(info.mn[2]+info.mx[2])/2];
const R=Math.max(info.mx[0]-info.mn[0],info.mx[1]-info.mn[1],info.mx[2]-info.mn[2])*1.7+0.15;
const rc=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top)];});
for(let i=0;i<4;i++){
  const a=i*Math.PI/2+Math.PI*0.25;
  const pos=[c[0]+R*Math.sin(a),c[1]+R*0.35,c[2]+R*Math.cos(a)];
  await pg.evaluate((p,t)=>{const v=window.__twin;v.camera.position.set(p[0],p[1],p[2]);v.controls.target.set(t[0],t[1],t[2]);v.controls.update();v.camera.updateMatrixWorld(true);},pos,c);
  await new Promise(r=>setTimeout(r,420));
  await pg.screenshot({path:`_checks/${TAG}_${i}.png`,clip:{x:rc[0],y:rc[1],width:420,height:360}});
}
console.log('ok',TAG,'size',[info.mx[0]-info.mn[0],info.mx[1]-info.mn[1],info.mx[2]-info.mn[2]].map(x=>Math.round(x*1000)).join('x'),'c',c.map(v=>v.toFixed(2)).join(','));
await b.close();server.close();
})();
