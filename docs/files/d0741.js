const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9201,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1000,height:800});
await pg.goto('http://127.0.0.1:9201/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,800));
const out=await pg.evaluate(()=>{
  const v=window.__twin;const L=[];
  // 找文字标签平面（有 map 的 PlaneGeometry）
  const panel=v.scene.getObjectByName('HMI_PANEL');
  panel.traverse(o=>{
    if(o.isMesh && o.geometry.type==='PlaneGeometry' && o.material.map){
      const cv=o.material.map.image;
      const ctx=cv.getContext('2d');
      const d=ctx.getImageData(0,0,cv.width,cv.height).data;
      // 统计非透明像素和白色像素
      let nonEmpty=0, white=0;
      for(let i=0;i<d.length;i+=4){
        if(d[i+3]>0)nonEmpty++;
        if(d[i]>200&&d[i+1]>200&&d[i+2]>200)white++;
      }
      L.push(`plane cv=${cv.width}x${cv.height} nonEmpty=${nonEmpty} whitePx=${white} pos=(${o.position.x},${o.position.y},${o.position.z})`);
    }
  });
  // 屏幕 canvas
  const sc=v._hmiScreen.material.map.image;
  const sctx=sc.getContext('2d');
  const sd=sctx.getImageData(0,0,sc.width,sc.height).data;
  let sNon=0;
  for(let i=0;i<sd.length;i+=4)if(sd[i+3]>0)sNon++;
  L.push(`screen cv=${sc.width}x${sc.height} nonEmpty=${sNon}`);
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
