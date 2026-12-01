// 量回转座下沿轮廓：按 24 个方位角统计最低顶点高度，与底座顶面比较
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9189,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:700,height:600});
await pg.goto('http://127.0.0.1:9189/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async()=>{
  const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
  v.setAnimationPlaying(false);v.setAutoRotate(false);
  for(const n of ['RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6']){const g=v.root.getObjectByName(n);if(g)g.quaternion.identity();}
  v.scene.updateMatrixWorld(true);
  const verts=n=>{
    const o=v.root.getObjectByName(n); if(!o) return [];
    const mw=o.matrixWorld, out=[];
    const push=(geo,mat)=>{
      const p=geo.attributes.position; if(!p) return;
      const a=new THREE.Vector3();
      for(let i=0;i<p.count;i++){a.fromBufferAttribute(p,i).applyMatrix4(mat);out.push([a.x,a.y,a.z]);}
    };
    if(o.isMesh){ push(o.geometry,mw); }
    else o.traverse(c=>{ if(c.isMesh) push(c.geometry,c.matrixWorld); });
    return out;
  };
  const vb=verts('工作台_工装04'), vy=verts('机械臂_大臂02');
  // 底座顶面：取最高 5% 顶点
  const yb=vb.map(p=>p[1]).sort((a,b)=>a-b);
  const baseTop=yb[Math.floor(yb.length*0.93)];
  // 底座中心
  let cx=0,cz=0; for(const p of vb){cx+=p[0];cz+=p[2];} cx/=vb.length; cz/=vb.length;
  const rows=[];
  for(let k=0;k<24;k++){
    const a0=k*Math.PI/12, a1=a0+Math.PI/12;
    let mn=Infinity, rr=0;
    for(const p of vy){
      const ang=Math.atan2(p[2]-cz,p[0]-cx); let d=ang-a0; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI;
      if(d<0||d>=Math.PI/12) continue;
      if(p[1]<mn){mn=p[1];rr=Math.hypot(p[0]-cx,p[2]-cz);}
    }
    rows.push({k,deg:Math.round(a0*180/Math.PI),minY:+mn.toFixed(3),r:+rr.toFixed(3),gap:+(mn-baseTop).toFixed(3)});
  }
  // 底座半径
  let rmax=0; for(const p of vb){const r=Math.hypot(p[0]-cx,p[2]-cz); if(p[1]>baseTop-0.02&&r>rmax)rmax=r;}
  return {baseTop:+baseTop.toFixed(3),center:[+cx.toFixed(3),+cz.toFixed(3)],baseR:+rmax.toFixed(3),rows};
});
console.log('底座顶面 y=',out.baseTop,' 中心',out.center,' 半径',out.baseR);
for(const r of out.rows)console.log(' 角度',String(r.deg).padStart(3),'回转座下沿 y='+r.minY,'r='+r.r,'间隙='+r.gap);
await b.close();server.close();})();
