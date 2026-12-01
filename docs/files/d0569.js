const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9547;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.hdr':'application/octet-stream' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:'new', args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'] });
  const pg=await b.newPage(); await pg.setViewport({width:1600,height:1200});
  await pg.goto(`http://127.0.0.1:${PORT}/index.html?v=${Date.now()}`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1500));
  const o = await pg.evaluate(()=>{
    const T=window.__THREE, v=window.__twin;
    const r2=v.renderer.domElement.getBoundingClientRect();
    const W=r2.width,H=r2.height;
    const rc=new T.Raycaster();
    const res={rect:[r2.left,r2.top,W,H], buf:[v.renderer.domElement.width,v.renderer.domElement.height], dpr:window.devicePixelRatio, cam:v.camera.type, hits:{}};
    for(const [px,py] of [[523,510],[130,974],[1000,900],[300,300]]){
      const ndc=new T.Vector2((px/W)*2-1,-(py/H)*2+1);
      rc.setFromCamera(ndc,v.camera);
      const hs=rc.intersectObject(v.root,true);
      res.hits[px+','+py]=hs.slice(0,3).map(h=>h.object.name+'@'+h.distance.toFixed(2));
    }
    res.rootChildren = v.root.children.length;
    res.sceneChildren = v.scene.children.map(o=>o.type+':'+(o.name||'')).slice(0,20);
    return res;
  });
  console.log(JSON.stringify(o,null,1));
  await b.close(); srv.close();
})();
