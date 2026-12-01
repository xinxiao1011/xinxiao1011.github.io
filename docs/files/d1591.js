const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(), PORT = 9557;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.hdr':'application/octet-stream' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
const M = () => {
  const T=window.__THREE,v=window.__twin,fa=v.flowAction;
  const base=fa.rigs.J1.getWorldPosition(new T.Vector3());
  const camAz=Math.atan2(v.camera.position.z-base.z,v.camera.position.x-base.x)*180/Math.PI;
  const el=Math.asin((v.camera.position.y-base.y)/v.camera.position.distanceTo(base))*180/Math.PI;
  const p3=fa.rigs.J3.getWorldPosition(new T.Vector3()),p5=fa.rigs.J5.getWorldPosition(new T.Vector3());
  const foreAz=Math.atan2(p5.z-p3.z,p5.x-p3.x)*180/Math.PI;
  const fl=v.root.getObjectByName('机械臂_法兰01');
  const W=v.renderer.domElement.clientWidth,H=v.renderer.domElement.clientHeight;
  const fp=(fl?fl.getWorldPosition(new T.Vector3()):p5.clone()).project(v.camera);
  const pp=p3.clone().project(v.camera);
  return { camAz:+camAz.toFixed(2), el:+el.toFixed(2), foreAz:+foreAz.toFixed(2),
    rel:+(((camAz-foreAz)+540)%360-180).toFixed(2),
    flangePx:[Math.round((fp.x*.5+.5)*W),Math.round((-fp.y*.5+.5)*H)],
    elbowPx:[Math.round((pp.x*.5+.5)*W),Math.round((-pp.y*.5+.5)*H)],
    saved:(()=>{try{return JSON.parse(localStorage.getItem('twin.camera.v2'));}catch(e){return 'ERR';}})() };
};
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:'new',
    args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'] });
  const pg=await b.newPage();
  await pg.setViewport({width:715,height:1024});
  const url=`http://127.0.0.1:${PORT}/index.html`;
  await pg.goto(url,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1200));
  console.log('A 首次载入      ', JSON.stringify(await pg.evaluate(M)));
  // 模拟用户拖到另一个方位（程序化改相机并触发 end 存档）
  await pg.evaluate(()=>{
    const T=window.__THREE,v=window.__twin,fa=v.flowAction;
    const base=fa.rigs.J1.getWorldPosition(new T.Vector3());
    const a=118*Math.PI/180,e=14*Math.PI/180,R=3.0;
    v.camera.position.set(base.x+R*Math.cos(e)*Math.cos(a), base.y+0.9+R*Math.sin(e), base.z+R*Math.cos(e)*Math.sin(a));
    v.controls.target.set(base.x, base.y+1.1, base.z);
    v.controls.update();
    v.controls.dispatchEvent({type:'end'});
  });
  await new Promise(r=>setTimeout(r,900));
  console.log('B 拖动后        ', JSON.stringify(await pg.evaluate(M)));
  await pg.reload({waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1500));
  console.log('C 刷新后        ', JSON.stringify(await pg.evaluate(M)));
  await pg.screenshot({path:'tools/qa/_scratch/round131/after_reload.png'});
  await b.close(); srv.close();
})();
