const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT=process.cwd(),OUT=path.join(__dirname,'_scratch','round131'),PORT=9561;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.hdr':'application/octet-stream'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';
 fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
const M=()=>{
  const T=window.__THREE,v=window.__twin,fa=v.flowAction;
  const base=fa.rigs.J1.getWorldPosition(new T.Vector3());
  const camAz=Math.atan2(v.camera.position.z-base.z,v.camera.position.x-base.x)*180/Math.PI;
  const el=Math.asin((v.camera.position.y-base.y)/v.camera.position.distanceTo(base))*180/Math.PI;
  const p3=fa.rigs.J3.getWorldPosition(new T.Vector3()),p5=fa.rigs.J5.getWorldPosition(new T.Vector3());
  const foreAz=Math.atan2(p5.z-p3.z,p5.x-p3.x)*180/Math.PI;
  const q=fa.rigs.J1.quaternion;
  const j1=Math.atan2(2*q.w*q.y,1-2*q.y*q.y)*180/Math.PI;
  const j6=fa.rigs.J6.getWorldPosition(new T.Vector3());
  const W=v.renderer.domElement.clientWidth,H=v.renderer.domElement.clientHeight;
  const fl=v.root.getObjectByName('机械臂_法兰01');
  const fp=(fl?fl.getWorldPosition(new T.Vector3()):p5.clone()).project(v.camera);
  const pp=p3.clone().project(v.camera);
  return {camAz:+camAz.toFixed(2),el:+el.toFixed(2),j1:+j1.toFixed(3),foreAz:+foreAz.toFixed(2),
    rel:+(((camAz-foreAz)+540)%360-180).toFixed(2),
    flangePx:[Math.round((fp.x*.5+.5)*W),Math.round((-fp.y*.5+.5)*H)],
    elbowPx:[Math.round((pp.x*.5+.5)*W),Math.round((-pp.y*.5+.5)*H)],
    j6:[+j6.x.toFixed(4),+j6.y.toFixed(4),+j6.z.toFixed(4)]};
};
(async()=>{
 fs.mkdirSync(OUT,{recursive:true});
 await new Promise(r=>srv.listen(PORT,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist']});
 const pg=await b.newPage(); await pg.setViewport({width:715,height:1024});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await pg.addStyleTag({content:'#app{display:block}.stage{position:fixed;inset:0;width:100vw;height:100vh;border:0}'});
 await pg.evaluate(()=>window.__twin.toggleLabels(false));
 await new Promise(r=>setTimeout(r,900));
 console.log('① 打开     ', JSON.stringify(await pg.evaluate(M)));
 await pg.screenshot({path:path.join(OUT,'v131_open.png')});
 // 模拟拖动到 4 个方位（每次停 1 s）
 for(const az of [120,200,290]){
   await pg.evaluate(a=>{
     const T=window.__THREE,v=window.__twin,fa=v.flowAction;
     const base=fa.rigs.J1.getWorldPosition(new T.Vector3());
     const r=Math.PI*a/180,e=18*Math.PI/180,R=v.camera.position.distanceTo(v.controls.target);
     v.camera.position.set(base.x+R*Math.cos(e)*Math.cos(r),base.y+1.2+R*Math.sin(e),base.z+R*Math.cos(e)*Math.sin(r));
     v.controls.update(); v.controls.dispatchEvent({type:'start'}); v.controls.dispatchEvent({type:'end'});
   },az);
   await new Promise(r=>setTimeout(r,1000));
   console.log(`② 拖到 ${az}°`, JSON.stringify(await pg.evaluate(M)));
 }
 await pg.screenshot({path:path.join(OUT,'v131_dragged.png')});
 await pg.reload({waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,1500));
 console.log('③ 刷新     ', JSON.stringify(await pg.evaluate(M)));
 console.log('errors:', errs.length ? errs : 'none');
 await b.close(); srv.close();
})();
