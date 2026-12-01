const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9761;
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
    const res=[];
    v.scene.traverse(o=>{
      if(!o.isMesh) return;
      if(!/台面/.test(o.name||'')) return;
      const bb=new T.Box3().setFromObject(o);
      res.push({n:o.name,vis:o.visible,parent:o.parent&&o.parent.name,
        min:bb.min.toArray().map(n=>+n.toFixed(3)), max:bb.max.toArray().map(n=>+n.toFixed(3)),
        vtx:o.geometry.attributes.position.count,
        mat:(Array.isArray(o.material)?'multi':(o.material&&o.material.name))});
    });
    /* 也列一下所有 BATCH_ 名字，看看台面03 是否已被合批 */
    const batches=[];
    v.scene.traverse(o=>{ if(o.isMesh && /^BATCH_/.test(o.name||'')) batches.push(o.name+':'+o.geometry.attributes.position.count); });
    return {res,batches};
  });
  out.res.forEach(r=>console.log(`${r.vis?'V':'x'} ${r.n.padEnd(26)} vtx=${String(r.vtx).padStart(6)}  ${JSON.stringify(r.min)} ~ ${JSON.stringify(r.max)}  mat=${r.mat} parent=${r.parent}`));
  console.log('--- BATCH ---'); out.batches.forEach(s=>console.log('  '+s));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
