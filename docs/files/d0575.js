const puppeteer=require('puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const ROOT=process.cwd();const PORT=9672;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
(async()=>{await new Promise(r=>srv.listen(PORT,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:800});
await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
await new Promise(r=>setTimeout(r,3200));
const out=await pg.evaluate(()=>{
  const fa=window.__twin.flowAction; fa.trigger();
  const log=[]; let last=''; let n=0;
  for(let i=0;i<40000;i++){
    fa.update(1/60); n++;
    const key=fa.stage+'_'+fa.seg;
    if(key!==last){ last=key; log.push({f:i,st:fa.stage,sg:fa.seg,loc:+(fa.state().local||0).toFixed(3),act:fa.active,el:+fa.elapsed.toFixed(1)}); }
    if(!fa.active) break;
  }
  return {log, n, stage:fa.stage, seg:fa.seg, act:fa.active, el:+fa.elapsed.toFixed(2)};
});
console.log(JSON.stringify(out.log.filter(x=>x.st===8))); console.log('frames',out.n,'end stage',out.stage,'active',out.act,'el',out.el);
await b.close();srv.close();})().catch(e=>{console.error(e);process.exit(1);});
