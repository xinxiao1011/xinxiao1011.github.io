const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9768;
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
    const m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}));
    m.updateMatrixWorld(true);
    const rc=new T.Raycaster(); rc.far=10;
    const centers=[[1.27,1.31],[1.30,-2.55],[-1.44,1.33],[-1.44,-2.55]];
    const res=[];
    for(const [cx,cz] of centers){
      let x0=9,x1=-9,z0=9,z1=-9,n=0;
      for(let x=cx-0.15;x<=cx+0.15;x+=0.006){
        for(let z=cz-0.15;z<=cz+0.15;z+=0.006){
          rc.set(new T.Vector3(x,4.60,z), new T.Vector3(0,-1,0));
          const h=rc.intersectObject(m,false);
          if(!h.length) continue;
          if(h[0].point.y<3.3) continue;
          n++; if(x<x0)x0=x; if(x>x1)x1=x; if(z<z0)z0=z; if(z>z1)z1=z;
        }
      }
      res.push({cx,cz,n, x0:+x0.toFixed(3),x1:+x1.toFixed(3), z0:+z0.toFixed(3),z1:+z1.toFixed(3),
        w:+(x1-x0).toFixed(3), d:+(z1-z0).toFixed(3)});
    }
    return res;
  });
  out.forEach(r=>console.log(`柱 @(${r.cx},${r.cz})  顶面 x ${r.x0}~${r.x1} (w=${r.w})  z ${r.z0}~${r.z1} (d=${r.d})  采样${r.n}`));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
