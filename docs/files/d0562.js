const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9290,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:900000,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9290/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,1500));
console.log(await pg.evaluate(()=>{const v=window.__twin,fa=v.flowAction;const o=[];
 o.push('flowAction='+Object.prototype.toString.call(fa));
 if(fa){o.push('keys='+Object.keys(fa).slice(0,25).join(','));
 o.push('rigs='+Object.prototype.toString.call(fa.rigs));
 if(fa.rigs)o.push('rigKeys='+Object.keys(fa.rigs).join(','));
 try{const gp=fa.gripPoint();o.push('gripPoint='+(gp?gp.toArray().map(n=>n.toFixed(3)).join(','):'null'));}catch(e){o.push('gripPoint ERR '+e.message);}
 try{const s=fa.rigs.J6.getWorldScale(new window.__THREE.Vector3()).x;o.push('J6 scale='+s);}catch(e){o.push('scale ERR '+e.message);}
 }
 return o.join('\n');}));
await b.close();server.close();})();
