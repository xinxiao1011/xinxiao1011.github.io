const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9484;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:600000,userDataDir:path.join(os.tmpdir(),'wb_gd_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:800,height:600});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(700);
 await pg.evaluate(()=>{ window.__twin.setAnimationPlaying(false); window.__twin.flowAction.trigger(); });
 const t0=Date.now();
 for(let i=0;i<12;i++){
   const need=2500+i*260-(Date.now()-t0); if(need>0) await wait(need);
   const o=await pg.evaluate(()=>{
     const TH=window.__THREE, v=window.__twin, fa=v.flowAction;
     const j6=fa.rigs.J6.getWorldPosition(new TH.Vector3());
     const pt=fa._ptBB;
     const inXY = pt ? (j6.x>pt.min.x-0.06&&j6.x<pt.max.x+0.06&&j6.z>pt.min.z-0.06&&j6.z<pt.max.z+0.06) : null;
     return {t:+(fa.elapsed).toFixed(2), seg:fa.seg, j6y:+j6.y.toFixed(4), guard:(j6.y<2.1202+0.140),
             inXY, ptMax: pt?pt.max.toArray().map(x=>+x.toFixed(3)):null, ptMin: pt?pt.min.toArray().map(x=>+x.toFixed(3)):null,
             gap:+v.gripJaw.gapNow.toFixed(1)};
   });
   console.log(JSON.stringify(o));
 }
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
