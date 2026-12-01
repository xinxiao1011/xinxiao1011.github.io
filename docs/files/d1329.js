const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9767;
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
    const rc=new T.Raycaster(); rc.far=10;
    const pts=[];
    for(let x=-1.70;x<=1.50;x+=0.04){
      for(let z=-2.75;z<=1.55;z+=0.04){
        rc.set(new T.Vector3(x,4.60,z), new T.Vector3(0,-1,0));
        const h=rc.intersectObjects(targets,false);
        if(!h.length) continue;
        const y=h[0].point.y;
        if(y>3.0) pts.push([+x.toFixed(2),+y.toFixed(3),+z.toFixed(2)]);
      }
    }
    return pts;
  });
  console.log('高于 3.0 m 的顶面采样点数', out.length);
  /* 按 10 cm 聚簇 */
  const m=new Map();
  for(const [x,y,z] of out){ const k=`${Math.round(x*10)},${Math.round(z*10)}`; let a=m.get(k); if(!a){a={n:0,x:0,z:0,y:0};m.set(k,a);} a.n++; a.x+=x; a.z+=z; a.y+=y; }
  const cl=[...m.values()].map(a=>({n:a.n,x:+(a.x/a.n).toFixed(2),z:+(a.z/a.n).toFixed(2),y:+(a.y/a.n).toFixed(3)})).sort((p,q)=>q.n-p.n);
  cl.slice(0,20).forEach(c=>console.log(`  n=${String(c.n).padStart(3)} x=${c.x} z=${c.z} y=${c.y}`));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
