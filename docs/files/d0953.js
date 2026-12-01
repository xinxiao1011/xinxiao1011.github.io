const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
  fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'});s.end(d);});});
const measure = pg => pg.evaluate(()=>new Promise(res=>{let n=0;const t0=performance.now();
  const tick=()=>{n++;if(performance.now()-t0<2200)requestAnimationFrame(tick);else res(+(n/((performance.now()-t0)/1000)).toFixed(1));};requestAnimationFrame(tick);}));
(async()=>{
  await new Promise(r=>server.listen(8931,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:false,args:['--window-size=1400,900','--no-sandbox']});
  const pg=await b.newPage(); await pg.setViewport({width:1400,height:860});
  await pg.goto('http://127.0.0.1:8931/index.html',{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
  await pg.evaluate(()=>document.getElementById('btn-play').click());
  const base = await measure(pg);
  await pg.evaluate(()=>{const v=window.__twin;v.scene.environment=null;v.meshes.forEach(m=>m.material.needsUpdate=true);});
  const noEnv = await measure(pg);
  await pg.evaluate(()=>{const v=window.__twin;v.renderer.setPixelRatio(0.8);v._fit&&v._fit();});
  const r80 = await measure(pg);
  await pg.evaluate(()=>{const v=window.__twin;v.renderer.shadowMap.enabled=false;});
  const noShadow = await measure(pg);
  const info = await pg.evaluate(()=>({calls:window.__twin.renderer.info.render.calls,tris:window.__twin.renderer.info.render.triangles,
    draw:[window.__twin.renderer.domElement.width,window.__twin.renderer.domElement.height]}));
  console.log('BASE',base,'| 去环境贴图',noEnv,'| +0.8分辨率',r80,'| +关阴影',noShadow);
  console.log('DRAW',JSON.stringify(info));
  await b.close(); server.close();
})();
