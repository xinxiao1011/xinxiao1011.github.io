const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await new Promise(r=>server.listen(9407,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:1200,height:800});
 await pg.goto('http://127.0.0.1:9407/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(1000);
 const r=await pg.evaluate(()=>{
  const v=window.__twin,TH=window.__THREE;
  return (v.labels||[]).map(L=>{
   const t=(L.spec&&L.spec.text)||'?';
   let p=null;
   if(L.el){const rc=L.el.getBoundingClientRect();p=[Math.round(rc.left),Math.round(rc.top)];}
   return [t,L.spec&&L.spec.tag,p];
  });
 });
 console.log('共 '+r.length+' 条');
 r.forEach(([t,tag,p])=>console.log('  '+String(t).padEnd(20)+String(tag).padEnd(12)+(p?('@ '+p.join(',')):'')));
 await b.close();server.close();})();
