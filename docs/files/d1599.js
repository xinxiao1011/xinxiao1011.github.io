const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(), OUT = __dirname, PORT = 9537;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.hdr':'application/octet-stream' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
const M = () => { const T=window.__THREE,v=window.__twin; const box=new T.Box3(),tmp=new T.Box3();
  v.root.traverse(o=>{ if(!o.isMesh||!o.geometry||!o.visible)return; if(!/^工作台/.test(o.name||''))return; box.union(tmp.setFromObject(o)); });
  const c=box.getCenter(new T.Vector3()),s=box.getSize(new T.Vector3()); let e=0;
  for(let i=0;i<8;i++){ const p=new T.Vector3(c.x+(i&1?s.x/2:-s.x/2),c.y+(i&2?s.y/2:-s.y/2),c.z+(i&4?s.z/2:-s.z/2)).project(v.camera); e=Math.max(e,Math.abs(p.x),Math.abs(p.y)); }
  return { aspect:+v.camera.aspect.toFixed(3), edge:+e.toFixed(3), dist:+v.camera.position.distanceTo(v.controls.target).toFixed(2) }; };
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:'new',
    args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'] });
  const pg=await b.newPage();
  await pg.setViewport({width:1500,height:850});
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1200));
  const a=await pg.evaluate(M);
  await pg.screenshot({path:path.join(OUT,'resize_a_1500x850.png')});
  await pg.setViewport({width:800,height:1100});
  await new Promise(r=>setTimeout(r,900));
  const c2=await pg.evaluate(M);
  await pg.screenshot({path:path.join(OUT,'resize_b_800x1100.png')});
  console.log(JSON.stringify({ before:a, afterResize:c2 },null,1));
  await b.close(); srv.close();
})();
