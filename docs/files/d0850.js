const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
await new Promise(r=>server.listen(9157,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1600,height:1000});
await pg.goto('http://127.0.0.1:9157/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{window.__twin.setAutoRotate(false);});
await new Promise(r=>setTimeout(r,1500));
const r=await pg.evaluate(()=>{
  const bs=window.__twin.labels.map(L=>{const e=L.el.getBoundingClientRect();return {t:L.spec.text,x:Math.round(e.left),y:Math.round(e.top),w:Math.round(e.width),h:Math.round(e.height)};});
  const ov=[];
  for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){
    const A=bs[i],B=bs[j];
    const ix=Math.min(A.x+A.w,B.x+B.w)-Math.max(A.x,B.x);
    const iy=Math.min(A.y+A.h,B.y+B.h)-Math.max(A.y,B.y);
    if(ix>0&&iy>0) ov.push(`${A.t} × ${B.t} 重叠 ${ix}x${iy}px`);
  }
  return {n:bs.length, ov};
});
console.log('标签数', r.n); console.log(r.ov.length?r.ov.join('\n'):'无重叠');
await b.close();server.close();
})();
