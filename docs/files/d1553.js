// 沿高度分带统计底座/回转座的最大半径，得到可对接的轮廓
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9191,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:700,height:600});
await pg.goto('http://127.0.0.1:9191/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async()=>{
  const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
  v.setAnimationPlaying(false);
  for(const n of ['RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6']){const g=v.root.getObjectByName(n);if(g)g.quaternion.identity();}
  v.root.getObjectByName('RIG_J1').rotation.set(0,0,0);
  v.root.getObjectByName('RIG_J2').rotation.set(0,0,0);
  v.scene.updateMatrixWorld(true);
  const verts=n=>{const o=v.root.getObjectByName(n);const out=[];
    const push=(geo,mat)=>{const p=geo.attributes.position;if(!p)return;const a=new THREE.Vector3();
      for(let i=0;i<p.count;i++){a.fromBufferAttribute(p,i).applyMatrix4(mat);out.push([a.x,a.y,a.z]);}};
    if(o.isMesh)push(o.geometry,o.matrixWorld);else o.traverse(c=>{if(c.isMesh)push(c.geometry,c.matrixWorld);});
    return out;};
  const vb=verts('工作台_工装04'), vy=verts('机械臂_大臂02');
  const box=(pts)=>{let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(const p of pts)for(let i=0;i<3;i++){mn[i]=Math.min(mn[i],p[i]);mx[i]=Math.max(mx[i],p[i]);}return{mn,mx};};
  const bb=box(vb);
  const cx=(bb.mn[0]+bb.mx[0])/2, cz=(bb.mn[2]+bb.mx[2])/2;
  const prof=(pts,name)=>{
    const rows=[];
    for(let y=Math.floor(bb.mn[1]*100)/100; y<=bb.mx[1]+0.30; y+=0.04){
      let rmax=0,rmin=1e9,cnt=0;
      for(const p of pts){ if(p[1]>=y-0.01&&p[1]<y+0.04){ const r=Math.hypot(p[0]-cx,p[2]-cz); rmax=Math.max(rmax,r); rmin=Math.min(rmin,r); cnt++; } }
      if(cnt) rows.push([+y.toFixed(2),+rmax.toFixed(3),+rmin.toFixed(3),cnt]);
    }
    return {name,rows};
  };
  return {cx:+cx.toFixed(3),cz:+cz.toFixed(3),baseBB:bb, base:prof(vb,'base'), yoke:prof(vy,'yoke'),
    yokeBB:box(vy)};
});
console.log('轴心 cx,cz =',out.cx,out.cz);
console.log('底座 y 范围',out.baseBB.mn[1].toFixed(3),'~',out.baseBB.mx[1].toFixed(3));
console.log('回转座 y 范围',out.yokeBB.mn[1].toFixed(3),'~',out.yokeBB.mx[1].toFixed(3));
const m=new Map();
for(const r of out.base.rows)m.set(r[0],{b:[r[1],r[3]]});
for(const r of out.yoke.rows){const e=m.get(r[0])||{};e.y=[r[1],r[3]];m.set(r[0],e);}
for(const [y,e] of [...m].sort((a,b)=>a[0]-b[0])) console.log(' y='+String(y).padEnd(5),'底座 maxR='+(e.b?e.b[0]:'-').toString().padEnd(6),' 回转座 maxR='+(e.y?e.y[0]:'-'));
await b.close();server.close();})();
