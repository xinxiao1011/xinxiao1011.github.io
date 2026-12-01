const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9762;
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
    const pos=o.geometry.attributes.position, m=o.matrixWorld;
    const V=new T.Vector3();
    const wp=i=>V.fromBufferAttribute(pos,i).applyMatrix4(m);
    /* 1) y>2.2 的顶点按 1 cm 格聚簇，找立柱 */
    const map=new Map();
    for(let i=0;i<pos.count;i++){
      wp(i); const x=V.x, y=V.y, z=V.z;
      if(y<2.2) continue;
      const k=`${Math.round(x*100)},${Math.round(z*100)}`;
      let a=map.get(k); if(!a){a={n:0,x:0,z:0,ymin:9,ymax:-9};map.set(k,a);}
      a.n++; a.x+=x; a.z+=z; if(y<a.ymin)a.ymin=y; if(y>a.ymax)a.ymax=y;
    }
    const cells=[...map.values()].map(a=>({n:a.n,x:+(a.x/a.n).toFixed(3),z:+(a.z/a.n).toFixed(3),y0:+a.ymin.toFixed(3),y1:+a.ymax.toFixed(3)}));
    cells.sort((p,q)=>q.n-p.n);
    return { total:pos.count, mat: m.elements.map(n=>+n.toFixed(3)), top: cells.slice(0,40) };
  });
  console.log('台面03 顶点', out.total, 'matrix', JSON.stringify(out.mat));
  out.top.forEach(c=>console.log(`  n=${String(c.n).padStart(4)}  x=${c.x}  z=${c.z}  y ${c.y0}~${c.y1}`));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
