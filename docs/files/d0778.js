// 零件色图（读回真实像素色）+ 每件采样得到“实际显示色” + bbox
// 用法: node idmap2.js OUT.png [CX CY CZ TX TY TZ]
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const OUT=process.argv[2]||'_checks/id2.png';
const P=process.argv[3]?[3,4,5].map(i=>+process.argv[i]):null;
const T=process.argv[6]?[6,7,8].map(i=>+process.argv[i]):null;
(async()=>{
await new Promise(r=>server.listen(9103,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9103/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{window.__twin.setAutoRotate(false);window.__twin.toggleLabels(false);});
await new Promise(r=>setTimeout(r,700));
const res=await pg.evaluate(async ({P,T})=>{
  const THREE=await import('./lib/three.module.min.js');
  const v=window.__twin;
  v.scene.traverse(o=>{ if(o.isMesh && ((o.name||'').startsWith('BATCH_')||o.userData.isBatch)) o.visible=false; });
  const list=[];
  v.root.traverse(o=>{ if(o.isMesh&&o.name&&!o.userData.isBatch) list.push(o); });
  v.scene.background=new THREE.Color(0x000000);
  const pal=[];
  list.forEach((o,i)=>{
    const k=(i*37)%512;
    const r=((k>>0)&7)*31+12, g=((k>>3)&7)*31+12, bl=((k>>6)&7)*31+12;
    const m=new THREE.MeshBasicMaterial({fog:false}); m.color.setRGB(r/255,g/255,bl/255);
    o.material=m; o.visible=true;
    pal.push({name:o.name,r,g,b:bl,obj:o});
  });
  if(P&&T){ v.camera.position.set(P[0],P[1],P[2]); v.controls.target.set(T[0],T[1],T[2]); v.controls.update(); }
  v.camera.updateMatrixWorld(true); v.root.updateMatrixWorld(true);
  v.renderer.render(v.scene,v.camera);
  const gl=v.renderer.getContext();
  const W=gl.drawingBufferWidth, H=gl.drawingBufferHeight;
  const buf=new Uint8Array(W*H*4);
  gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,buf);
  const at=(x,y)=>{ if(x<0||y<0||x>=W||y>=H) return null; const i=((H-1-y)*W+x)*4; return [buf[i],buf[i+1],buf[i+2]]; };
  // 每件：投影 bbox，再在内部采样取众数色
  const cam=v.camera, vv=new THREE.Vector3();
  const out=[];
  for(const p of pal){
    const o=p.obj;
    if(!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb=o.geometry.boundingBox, m=o.matrixWorld;
    let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,any=false;
    for(const X of [bb.min.x,bb.max.x])for(const Y of [bb.min.y,bb.max.y])for(const Z of [bb.min.z,bb.max.z]){
      vv.set(X,Y,Z).applyMatrix4(m);
      if(vv.clone().sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3()))<=0) continue;
      vv.project(cam);
      const sx=(vv.x*.5+.5)*W, sy=(-vv.y*.5+.5)*H;
      if(!isFinite(sx)||!isFinite(sy)) continue;
      x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy);any=true;
    }
    if(!any) continue;
    // 采样
    const cnt=new Map();
    const nx=Math.max(2,Math.min(24,Math.round(x1-x0))), ny=Math.max(2,Math.min(24,Math.round(y1-y0)));
    for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
      const x=Math.round(x0+(x1-x0)*i/nx), y=Math.round(y0+(y1-y0)*j/ny);
      const c=at(x,y); if(!c) continue;
      const k=c[0]|(c[1]<<8)|(c[2]<<16);
      cnt.set(k,(cnt.get(k)||0)+1);
    }
    let best=null,bn=0;
    for(const [k,n] of cnt) if(n>bn){bn=n;best=k;}
    if(!best) continue;
    out.push({name:o.name,color:[best&255,(best>>8)&255,(best>>16)&255],hits:bn,
      box:[Math.round(x0),Math.round(y0),Math.round(x1),Math.round(y1)]});
  }
  const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  const ctx=cv.getContext('2d'); const img=ctx.createImageData(W,H);
  for(let y=0;y<H;y++){ const si=(H-1-y)*W*4, di=y*W*4; img.data.set(buf.subarray(si,si+W*4),di); }
  for(let i=3;i<img.data.length;i+=4) img.data[i]=255;
  ctx.putImageData(img,0,0);
  return {png:cv.toDataURL('image/png'),W,H,parts:out};
},{P,T});
fs.writeFileSync(OUT,Buffer.from(res.png.split(',')[1],'base64'));
fs.writeFileSync(OUT.replace(/\.png$/,'.json'),JSON.stringify({W:res.W,H:res.H,parts:res.parts},null,0));
console.log('ok',OUT,res.W+'x'+res.H,'samples',res.parts.length);
await b.close();server.close();
})();
