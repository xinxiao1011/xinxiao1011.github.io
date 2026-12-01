// 单件隔离 + 指定机位
// node isoshot.js NAME CX CY CZ TX TY TZ OUT
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const NAME=process.argv[2],P=[3,4,5].map(i=>+process.argv[i]),T=[6,7,8].map(i=>+process.argv[i]),OUT=process.argv[9]||'isoshot';
(async()=>{
await new Promise(r=>server.listen(9107,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9107/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{window.__twin.setAutoRotate(false);window.__twin.toggleLabels(false);});
await new Promise(r=>setTimeout(r,600));
const ok=await pg.evaluate(({NAME,P,T})=>{
  const v=window.__twin,t=v.root.getObjectByName(NAME); if(!t) return false;
  v.scene.traverse(o=>{ if(o.isMesh&&o!==t) o.visible=false; });
  t.visible=true;
  v.camera.position.set(P[0],P[1],P[2]); v.controls.target.set(T[0],T[1],T[2]);
  v.controls.update(); v.camera.updateMatrixWorld(true);
  return true;
},{NAME,P,T});
if(!ok){console.log('missing',NAME);process.exit(1);}
await new Promise(r=>setTimeout(r,600));
const rc=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top)];});
await pg.screenshot({path:'_checks/'+OUT+'.png',clip:{x:rc[0],y:rc[1],width:600,height:520}});
console.log('ok',OUT);
await b.close();server.close();
})();
