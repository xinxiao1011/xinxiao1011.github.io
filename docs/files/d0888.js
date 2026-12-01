const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9194,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:600,height:400});
await pg.goto('http://127.0.0.1:9194/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const v=window.__twin; const rows=[];
  for(const n of ['机械臂_大臂02','机械臂_大臂01','工作台_工装04']){
    const m=v.root.getObjectByName(n); if(!m) {rows.push(n+' MISS');continue;}
    const mt=m.userData.matOriginal||m.material;
    rows.push(n+' | '+mt.name+' type='+mt.type+' color=#'+(mt.color?mt.color.getHexString():'-')+
      ' rough='+mt.roughness+' metal='+mt.metalness+' map='+(mt.map?'yes':'no')+' side='+mt.side+' vc='+mt.vertexColors);
  }
  const bb=(n)=>{const THREE=window.__THREE;return null;};
  return rows;
});
console.log(out.join('\n'));
await b.close();server.close();})();
