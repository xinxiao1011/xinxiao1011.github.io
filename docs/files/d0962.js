// 顶端视：把画布像素反投影到 y=1.66 平面，列出附近零件
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const PXL=[+process.argv[2]||483,+process.argv[3]||220];
(async()=>{
await new Promise(r=>server.listen(9168,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1100});
await pg.goto('http://127.0.0.1:9168/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>window.__twin.toggleLabels(false));
await pg.evaluate(()=>{const v=window.__twin;v.camera.position.set(0,9,0.02);v.controls.target.set(0,1.0,0);v.controls.update();v.camera.updateMatrixWorld(true);});
await new Promise(r=>setTimeout(r,500));
const res=await pg.evaluate((PXL)=>{
  const v=window.__twin,el=v.renderer.domElement,W=el.clientWidth,H=el.clientHeight;
  // 屏幕 → NDC
  const ndc={x:(PXL[0]/W)*2-1,y:-(PXL[1]/H)*2+1};
  // 手动 unproject：inv(proj*view) * (ndc,0.5,1)
  const e=v.camera.projectionMatrix.elements, ev=v.camera.matrixWorldInverse.elements;
  const mul=(A,B)=>{const C=new Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=A[k*4+j]*B[i*4+k];C[i*4+j]=s;}return C;};
  const inv=(m)=>{const a=m,o=new Array(16);const b00=a[0]*a[5]-a[1]*a[4],b01=a[0]*a[6]-a[2]*a[4],b02=a[0]*a[7]-a[3]*a[4],b03=a[1]*a[6]-a[2]*a[5],b04=a[1]*a[7]-a[3]*a[5],b05=a[2]*a[7]-a[3]*a[6],b06=a[8]*a[13]-a[9]*a[12],b07=a[8]*a[14]-a[10]*a[12],b08=a[8]*a[15]-a[11]*a[12],b09=a[9]*a[14]-a[10]*a[13],b10=a[9]*a[15]-a[11]*a[13],b11=a[10]*a[15]-a[11]*a[14];
    const det=b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06; if(!det) return null; const d=1/det;
    o[0]=(a[5]*b11-a[6]*b10+a[7]*b09)*d; o[1]=(a[2]*b10-a[1]*b11-a[3]*b09)*d; o[2]=(a[13]*b05-a[14]*b04+a[15]*b03)*d; o[3]=(a[10]*b02-a[9]*b03-a[11]*b01)*d;
    o[4]=(a[6]*b08-a[4]*b11-a[7]*b07)*d; o[5]=(a[0]*b11-a[2]*b08+a[3]*b07)*d; o[6]=(a[14]*b02-a[12]*b03-a[15]*b01)*d; o[7]=(a[8]*b03-a[10]*b00-a[11]*b02)*d;
    o[8]=(a[4]*b10-a[5]*b08+a[7]*b06)*d; o[9]=(a[1]*b08-a[0]*b10-a[3]*b06)*d; o[10]=(a[12]*b05-a[13]*b02+a[15]*b00)*d; o[11]=(a[9]*b00-a[8]*b01-a[11]*b05)*d;
    o[12]=(a[5]*b07-a[4]*b09-a[6]*b06)*d; o[13]=(a[0]*b09-a[1]*b07+a[2]*b06)*d; o[14]=(a[13]*b01-a[12]*b04-a[14]*b00)*d; o[15]=(a[8]*b01-a[9]*b02+a[10]*b00)*d;
    return o;};
  const PV=mul(e,ev), IPV=inv(PV);
  const tx=(IPV[0]*ndc.x+IPV[4]*ndc.y+IPV[8]*0.5+IPV[12]), ty=(IPV[1]*ndc.x+IPV[5]*ndc.y+IPV[9]*0.5+IPV[13]),
        tz=(IPV[2]*ndc.x+IPV[6]*ndc.y+IPV[10]*0.5+IPV[14]), tw=(IPV[3]*ndc.x+IPV[7]*ndc.y+IPV[11]*0.5+IPV[15]);
  const cp=v.camera.position;
  const dx=tx/tw-cp.x, dy=ty/tw-cp.y, dz=tz/tw-cp.z;
  const t=(1.66-cp.y)/dy;                        // 打到台面高度
  const hit=[cp.x+dx*t, 1.66, cp.z+dz*t];
  // 附近零件
  const xf=(m,p)=>{const q=m.elements;return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12],q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13],q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]];};
  const rows=[];
  v.root.traverse(o=>{
    if(!o.isMesh||!o.geometry) return;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox,pts=[];
    for(let i=0;i<8;i++) pts.push(xf(o.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
    const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))), mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
    const c=[(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2];
    const d=Math.hypot(c[0]-hit[0],c[2]-hit[2]);
    if(d>0.45) return;
    rows.push({n:o.name,d:+d.toFixed(2),s:[(mx[0]-mn[0])*1000,(mx[1]-mn[1])*1000,(mx[2]-mn[2])*1000].map(Math.round),y:[+mn[1].toFixed(2),+mx[1].toFixed(2)],c:c.map(x=>+x.toFixed(2))});
  });
  rows.sort((a,b)=>a.d-b.d);
  return {hit:hit.map(x=>+x.toFixed(2)),rows};
},PXL);
console.log('命中点',res.hit.join(','));
for(const r of res.rows) console.log(`${String(r.d).padStart(5)} ${String(r.s[0]).padStart(5)}x${String(r.s[1]).padStart(4)}x${String(r.s[2]).padStart(5)}  y${r.y[0]}~${r.y[1]}  c(${r.c})  ${r.n}`);
await b.close();server.close();
})();
