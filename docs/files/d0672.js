// 对指定零件 focusOn + select，出近景
// node focus.js NAME TAG [ROT]
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const NAME=process.argv[2], TAG=process.argv[3]||'f';
(async()=>{
await new Promise(r=>server.listen(9174,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9174/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>window.__twin.toggleLabels(false));
await new Promise(r=>setTimeout(r,500));
const ok=await pg.evaluate((n)=>{const t=window.__twin;const o=t.root.getObjectByName(n);if(!o)return false;t.focusOn(o);t.select(o);return true;},NAME);
console.log('focus',NAME,ok);
await new Promise(r=>setTimeout(r,900));
const clip=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];});
await pg.screenshot({path:`_checks/${TAG}.png`,clip:{x:clip[0],y:clip[1],width:clip[2],height:clip[3]}});
console.log('ok',TAG);
await b.close();server.close();
})();
