// 采样回转座裙边下沿：逐角度最低外沿 (r>0.42) 的高度与半径
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9193,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:700,height:600});
await pg.goto('http://127.0.0.1:9193/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async()=>{
  const v=window.__twin;const THREE=await import('/lib/three.module.min.js');
  v.setAnimationPlaying(false);
  for(const n of ['RIG_J1','RIG_J2']){const g=v.root.getObjectByName(n);g.quaternion.identity();}
  v.scene.updateMatrixWorld(true);
  const o=v.root.getObjectByName('机械臂_大臂02');
  const cx=-0.432,cz=-0.437;
  const pts=[];const p=o.geometry.attributes.position,a=new THREE.Vector3();
  for(let i=0;i<p.count;i++){a.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);pts.push([a.x,a.y,a.z]);}
  const N=36, rows=[];
  for(let k=0;k<N;k++){
    const a0=-Math.PI+k*2*Math.PI/N, a1=a0+2*Math.PI/N;
    let mn=Infinity,rAt=0, maxR=0;
    for(const q of pts){
      const dx=q[0]-cx, dz=q[2]-cz, r=Math.hypot(dx,dz);
      if(r<0.30) continue;
      let ang=Math.atan2(dz,dx); let d=ang-a0; while(d<0)d+=2*Math.PI; while(d>=2*Math.PI)d-=2*Math.PI;
      if(d>=2*Math.PI/N) continue;
      maxR=Math.max(maxR,r);
      if(q[1]<mn){mn=q[1];rAt=r;}
    }
    rows.push({deg:Math.round(a0*180/Math.PI),minY:isFinite(mn)?+mn.toFixed(3):null,rAt:+rAt.toFixed(3),maxR:+maxR.toFixed(3)});
  }
  // 底座顶面与半径
  const ob=v.root.getObjectByName('工作台_工装04');const pm=ob.geometry.attributes.position;let top=-1e9, rTop=0;
  for(let i=0;i<pm.count;i++){a.fromBufferAttribute(pm,i).applyMatrix4(ob.matrixWorld);if(a.y>top){top=a.y;}}
  for(let i=0;i<pm.count;i++){a.fromBufferAttribute(pm,i).applyMatrix4(ob.matrixWorld);if(a.y>top-0.02){const r=Math.hypot(a.x-cx,a.z-cz);rTop=Math.max(rTop,r);}}
  return {rows,baseTop:+top.toFixed(3),baseRtop:+rTop.toFixed(3)};
});
console.log('底座顶面 y=',out.baseTop,' 顶沿半径=',out.baseRtop);
for(const r of out.rows)console.log(' θ='+String(r.deg).padStart(4),'裙边最低 y='+(r.minY===null?'--':r.minY),' 该点 r='+r.rAt,' 最大R='+r.maxR);
await b.close();server.close();})();
