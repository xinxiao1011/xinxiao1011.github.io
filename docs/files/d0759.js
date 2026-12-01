const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9281,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
const logs=[];pg.on('console',m=>logs.push(m.type()+': '+m.text()));
await pg.goto('http://127.0.0.1:9281/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:150000});
const o=await pg.evaluate(()=>{
  const v=window.__twin,THREE=window.__THREE;
  const h=v.root.getObjectByName('工作台_工装71');
  const p=v.scene.getObjectByName('HMI_PANEL');
  const bx=h?new THREE.Box3().setFromObject(h):null;
  return {host:!!h, mat:h?h.material.name+' #'+h.material.color.getHexString():null,
    tri:h?(h.geometry.index?h.geometry.index.count/3:h.geometry.attributes.position.count/3):0,
    dressed:h?!!h.userData.hmiDressed:null,
    panelKids:p?p.children.length:0,
    hostBox: bx?[bx.min.toArray().map(n=>+n.toFixed(3)),bx.max.toArray().map(n=>+n.toFixed(3))]:null,
    parts:v.meshes.length};
});
console.log(JSON.stringify(o,null,1));
console.log(logs.filter(l=>l.includes('HMI')||l.includes('error')).join('\n'));
await b.close();server.close();})();
