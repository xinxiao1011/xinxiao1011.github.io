const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9300,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
pg.on('pageerror',e=>console.log('[pageerror]',e.message));
await pg.goto('http://127.0.0.1:9300/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:150000});
const o=await pg.evaluate(()=>{const THREE=window.__THREE,tw=window.__twin;
 const v=tw.scene.getObjectByName('FLOW_VAC'); const out=[];
 v.traverse(m=>{ if(!m.isMesh) return; const bb=new THREE.Box3().setFromObject(m);
  out.push({n:m.name,color:m.material.color.getHexString(),metal:m.material.metalness,rough:m.material.roughness,
   y:[+bb.min.y.toFixed(4),+bb.max.y.toFixed(4)], visible:m.visible, tone:m.material.toneMapped});});
 return out;});
console.log(JSON.stringify(o,null,1));
await b.close();server.close();})();
