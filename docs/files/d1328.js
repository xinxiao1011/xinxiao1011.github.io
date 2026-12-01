const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9766;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
  const pg=await b.newPage();
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1500));
  const out=await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE;
    v.scene.updateMatrixWorld(true);
    const targets=[];
    v.scene.traverse(o=>{ if(o.isMesh && o.visible && /^BATCH_/.test(o.name||'')) targets.push(o); });
    const rc=new T.Raycaster(); rc.far=20;
    const hit=(from,dir)=>{
      rc.set(new T.Vector3(...from), new T.Vector3(...dir).normalize());
      const r=rc.intersectObjects(targets,false);
      return r.length? {d:+r[0].distance.toFixed(4), p:r[0].point.toArray().map(n=>+n.toFixed(4)), n:r[0].face? r[0].face.normal.toArray().map(x=>+x.toFixed(2)):null} : null;
    };
    const corners=[[1.318,1.332],[1.318,-2.556],[-1.470,1.332],[-1.470,-2.556]];
    const res=[];
    for(const [cx,cz] of corners){
      const row={cx,cz,y:2.30};
      row.xp=hit([cx-0.60,2.30,cz],[1,0,0]);    // 从内侧朝 +x 打
      row.xn=hit([cx+0.60,2.30,cz],[-1,0,0]);
      row.zp=hit([cx,2.30,cz-0.60],[0,0,1]);
      row.zn=hit([cx,2.30,cz+0.60],[0,0,-1]);
      row.top=hit([cx,4.60,cz],[0,-1,0]);        // 从上往下打，找柱顶
      res.push(row);
    }
    return res;
  });
  out.forEach(r=>{
    const f=o=>o?`${o.d}  p=${JSON.stringify(o.p)} n=${JSON.stringify(o.n)}`:'miss';
    console.log(`角 (${r.cx}, ${r.cz}) y=${r.y}`);
    console.log('   +x: '+f(r.xp)+'\n   -x: '+f(r.xn)+'\n   +z: '+f(r.zp)+'\n   -z: '+f(r.zn)+'\n   顶: '+f(r.top));
  });
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
