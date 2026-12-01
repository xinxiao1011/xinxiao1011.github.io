const puppeteer=require('puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const ROOT=process.cwd();const PORT=9677;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
(async()=>{await new Promise(r=>srv.listen(PORT,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:800});
await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
await new Promise(r=>setTimeout(r,3200));
const out=await pg.evaluate(()=>{
  const v=window.__twin,T=window.__THREE,fa=v.flowAction;
  const box=fa.box; box.updateMatrixWorld(true);
  const all=new T.Box3().setFromObject(box);
  const kids=[];
  box.traverse(o=>{ if(!o.isMesh)return; const bb=new T.Box3().setFromObject(o);
    kids.push({name:o.name||'(mesh)', size:[+(bb.max.x-bb.min.x).toFixed(4),+(bb.max.y-bb.min.y).toFixed(4),+(bb.max.z-bb.min.z).toFixed(4)],
      y:[+bb.min.y.toFixed(4),+bb.max.y.toFixed(4)]}); });
  // 按高度切片量最大外廓（找是不是有一圈沿口更宽）
  const pos=[]; box.traverse(o=>{if(o.isMesh)pos.push(o);});
  const slice=[];
  for(let y=2.00;y<2.14;y+=0.01){
    let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
    const p=new T.Vector3();
    for(const m of pos){ const pa=m.geometry.attributes.position; m.updateMatrixWorld(true);
      for(let i=0;i<pa.count;i++){ p.fromBufferAttribute(pa,i); m.localToWorld(p);
        if(p.y>=y&&p.y<y+0.01){ x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z);} } }
    if(x1>-1e8) slice.push({y:+y.toFixed(2), w:+(x1-x0).toFixed(4), d:+(z1-z0).toFixed(4)});
  }
  return { size:[+(all.max.x-all.min.x).toFixed(4),+(all.max.y-all.min.y).toFixed(4),+(all.max.z-all.min.z).toFixed(4)], kids, slice };
});
console.log('box 总尺寸', out.size);
out.kids.forEach(k=>console.log('  ',k.name, k.size, 'y',k.y));
console.log('按高度切片（宽/深）'); out.slice.forEach(s=>console.log('   y',s.y.toFixed(2), s.w, s.d));
await b.close();srv.close();})().catch(e=>{console.error(e);process.exit(1);});
