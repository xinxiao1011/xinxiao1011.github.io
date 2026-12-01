const puppeteer=require('puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const ROOT=process.cwd();const PORT=9674;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
(async()=>{await new Promise(r=>srv.listen(PORT,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:800});
await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
await new Promise(r=>setTimeout(r,3200));
const out=await pg.evaluate(()=>{
  const v=window.__twin,T=window.__THREE,fa=v.flowAction,arm=v.unloadArm;
  const K=arm.group.scale.x;
  const rows=[]; fa.trigger();
  for(let i=0;i<36000;i++){
    fa.update(1/60);
    if(fa.stage===8 && [3,4,5,6,8,9,11].includes(fa.seg) && Math.abs((fa.state().local||0)-0.5)<0.004){
      const pz=arm.jawParts.map(p=>p.m.position.z);
      const gb=arm.jawParts.map(p=>p.m.geometry.boundingBox);
      const gapWorld=(gb[1].min.z+pz[1])-(gb[0].max.z+pz[0]); // 局部 mm → 世界 mm
      rows.push({seg:fa.seg, pz:pz.map(x=>+x.toFixed(3)), gapMM:+(gapWorld*K*1000).toFixed(1),
        geoZ: gb.map(g=>[+g.min.z.toFixed(2),+g.max.z.toFixed(2)])});
    }
  }
  return rows;
});
console.log(JSON.stringify(out,null,0));
await b.close();srv.close();})().catch(e=>{console.error(e);process.exit(1);});
