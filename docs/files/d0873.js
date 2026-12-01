// 环绕某点拍多张近景，用于比对人眼截图
// node look_area.js CX CY CZ R N TAG
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const C=[+process.argv[2],+process.argv[3],+process.argv[4]];
const R=+process.argv[5]||1.4, N=+process.argv[6]||4, TAG=process.argv[7]||'area';
(async()=>{
await new Promise(r=>server.listen(9173,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9173/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>window.__twin.toggleLabels(false));
await new Promise(r=>setTimeout(r,600));
const clip=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];});
for(let i=0;i<N;i++){
  const a=(i/N)*Math.PI*2+Math.PI*0.15, e=Math.PI*0.30;
  const pos=[C[0]+R*Math.sin(a)*Math.cos(e),C[1]+R*Math.sin(e),C[2]+R*Math.cos(a)*Math.cos(e)];
  await pg.evaluate((p,t)=>{const v=window.__twin;v.camera.position.set(p[0],p[1],p[2]);v.controls.target.set(t[0],t[1],t[2]);v.controls.update();v.camera.updateMatrixWorld(true);},pos,C);
  await new Promise(r=>setTimeout(r,420));
  await pg.screenshot({path:`_checks/${TAG}_${i}.png`,clip:{x:clip[0],y:clip[1],width:clip[2],height:clip[3]}});
  console.log('shot',TAG+'_'+i);
}
await b.close();server.close();
})();
