const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9769;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
  const pg=await b.newPage();
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1500));
  const out=await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE;
    v.scene.updateMatrixWorld(true);
    const o=v.scene.getObjectByName('工作台_台面03');
    const g=o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide})); m.updateMatrixWorld(true);
    const rc=new T.Raycaster(); rc.far=10;
    const rows=[];
    for(let z=1.285;z<=1.380;z+=0.008){
      let s='';
      for(let x=1.200;x<=1.372;x+=0.006){
        rc.set(new T.Vector3(x,4.60,z), new T.Vector3(0,-1,0));
        const h=rc.intersectObject(m,false);
        s += (h.length && h[0].point.y>3.3) ? '#' : '.';
      }
      rows.push(`z=${z.toFixed(3)} `+s);
    }
    return rows;
  });
  console.log('x 从 1.200 → 1.372，每格 6 mm');
  out.forEach(r=>console.log(r));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
