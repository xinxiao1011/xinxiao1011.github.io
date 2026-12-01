const puppeteer=require('puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const ROOT=process.cwd();const PORT=9661;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
(async()=>{await new Promise(r=>srv.listen(PORT,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:800});
const errs=[]; pg.on('pageerror',e=>errs.push(String(e))); pg.on('console',m=>{if(m.type()==='error')errs.push('console:'+m.text());});
await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
await new Promise(r=>setTimeout(r,3500));
const out=await pg.evaluate(()=>{
  const fa=window.__twin.flowAction; fa.trigger();
  const log=[]; let lastStage=-1;
  for(let i=0;i<40000;i++){
    fa.update(1/60);
    if(fa.stage!==lastStage){ lastStage=fa.stage; log.push({f:i,el:+fa.elapsed.toFixed(2),stage:fa.stage,seg:fa.seg,active:fa.active}); }
    if(!fa.active){ log.push({f:i,el:+fa.elapsed.toFixed(2),end:true,stage:fa.stage,seg:fa.seg}); break; }
  }
  return {log, cycles:fa.cycleCount, elapsed:+fa.elapsed.toFixed(2)};
});
console.log(JSON.stringify(out.log,null,0));
console.log('elapsed',out.elapsed,'cycles',out.cycles,'errs',errs.slice(0,3));
await b.close();srv.close();})().catch(e=>{console.error(e);process.exit(1);});
