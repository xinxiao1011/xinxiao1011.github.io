const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9765;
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
    const o=v.scene.getObjectByName('工作台_台面03');
    const pos=o.geometry.attributes.position, m=o.matrixWorld, V=new T.Vector3();
    const map=new Map();
    for(let i=0;i<pos.count;i++){
      V.fromBufferAttribute(pos,i).applyMatrix4(m);
      const k=`${Math.round(V.x/0.02)},${Math.round(V.z/0.02)}`;
      let a=map.get(k); if(!a){a={n:0,x:0,z:0,y0:9,y1:-9};map.set(k,a);}
      a.n++; a.x+=V.x; a.z+=V.z; if(V.y<a.y0)a.y0=V.y; if(V.y>a.y1)a.y1=V.y;
    }
    const cells=[...map.values()].map(a=>({n:a.n,x:+(a.x/a.n).toFixed(3),z:+(a.z/a.n).toFixed(3),y0:+a.y0.toFixed(2),y1:+a.y1.toFixed(2)}));
    /* 只看“跨到柱顶 3.3 且从 1.6 以下长上来”的格 */
    const tall=cells.filter(c=>c.y1>3.30 && c.y0<1.70);
    return { n:cells.length, tall: tall.sort((p,q)=>p.x-q.x||p.z-q.z) };
  });
  console.log('总格数', out.n, ' 立柱格数', out.tall.length);
  out.tall.forEach(c=>console.log(`   x=${c.x}  z=${c.z}  y ${c.y0}~${c.y1}`));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
