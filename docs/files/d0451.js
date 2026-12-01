const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(), OUT = path.join(__dirname,'_scratch','round131'), PORT = 9555;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.hdr':'application/octet-stream' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
(async()=>{
  fs.mkdirSync(OUT,{recursive:true});
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:'new',
    args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'] });
  const pg=await b.newPage();
  await pg.setViewport({width:715,height:1024});
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await pg.addStyleTag({content:'#app{display:block}.stage{position:fixed;inset:0;width:100vw;height:100vh;border:0}'});
  await new Promise(r=>setTimeout(r,1200));
  await pg.evaluate(()=>{ const v=window.__twin; v._autoFrame=false; v.resetView(); v.toggleLabels(false); });
  await new Promise(r=>setTimeout(r,600));
  const info = await pg.evaluate(()=>{
    const T=window.__THREE,v=window.__twin,fa=v.flowAction;
    const base=fa.rigs.J1.getWorldPosition(new T.Vector3());
    const camAz=Math.atan2(v.camera.position.z-base.z, v.camera.position.x-base.x)*180/Math.PI;
    const el=Math.asin((v.camera.position.y-base.y)/v.camera.position.distanceTo(base))*180/Math.PI;
    const p3=fa.rigs.J3.getWorldPosition(new T.Vector3()), p5=fa.rigs.J5.getWorldPosition(new T.Vector3());
    const foreAz=Math.atan2(p5.z-p3.z,p5.x-p3.x)*180/Math.PI;
    // 法兰中心投到像素
    const fl=v.root.getObjectByName('机械臂_法兰01');
    const fp=fl?fl.getWorldPosition(new T.Vector3()).project(v.camera):null;
    const pp=p3.clone().project(v.camera);
    const W=v.renderer.domElement.clientWidth, H=v.renderer.domElement.clientHeight;
    return { camAz:+camAz.toFixed(2), el:+el.toFixed(2), foreAz:+foreAz.toFixed(2), j1:+(fa.idleJ1*180/Math.PI).toFixed(3),
      flangePx: fp?[Math.round((fp.x*0.5+0.5)*W), Math.round((-fp.y*0.5+0.5)*H)]:null,
      elbowPx: [Math.round((pp.x*0.5+0.5)*W), Math.round((-pp.y*0.5+0.5)*H)], canvas:[W,H] };
  });
  console.log(JSON.stringify(info));
  await pg.screenshot({path:path.join(OUT,'canon_full.png')});
  await b.close(); srv.close();
})();
