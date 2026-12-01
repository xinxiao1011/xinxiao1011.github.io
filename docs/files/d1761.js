/* 光幕装载自检 + 近景出图 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9771;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
const OUT='tools/qa/_scratch/round143';
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
  const pg=await b.newPage();
  await pg.setViewport({width:1000,height:800});
  const logs=[]; pg.on('console',m=>{const t=m.text(); if(/安全光幕|LC\]|error|Error/.test(t)) logs.push(t);});
  pg.on('pageerror',e=>logs.push('ERR '+e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1800));
  console.log(logs.join('\n')||'(无相关日志)');

  const info=await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE;
    v.labelsVisible=false; try{ if(v.labelLayer) v.labelLayer.style.display='none'; }catch(e){}
    document.querySelectorAll('.topbar,.panel,.footer,.stage > *,.action-toast,#overlay').forEach(e=>{ if(e.tagName!=='CANVAS'&&!e.querySelector('canvas')) e.style.display='none'; });
    const cv=v.renderer.domElement; Object.assign(cv.style,{position:'fixed',left:'0',top:'0',width:'100vw',height:'100vh',zIndex:'0'});
    v.renderer.setSize(window.innerWidth,window.innerHeight,false);
    v.scene.background=new T.Color(0xf4f6f9);
    const lc=v.lightCurtains;
    if(!lc) return {err:'no lightCurtains'};
    const g=lc[0].group, bb=new T.Box3().setFromObject(g);
    return { n:lc.length,
      bb:[bb.min.toArray().map(n=>+n.toFixed(3)),bb.max.toArray().map(n=>+n.toFixed(3))],
      pos:g.position.toArray().map(n=>+n.toFixed(3)),
      meshes:g.children.map(m=>m.name.replace('（'+lc[0].tag+'）','')+':'+ (m.geometry.index?m.geometry.index.count/3:0)+'面') };
  });
  console.log(JSON.stringify(info,null,1));

  const cams=[
    ['close',[0.62,3.30,1.92],[1.15,3.06,1.33],24],
    ['iso',[0.20,3.70,2.35],[1.16,3.06,1.33],28],
    ['top',[0.45,4.30,1.60],[1.16,3.06,1.33],26],
    ['far',[-1.20,3.40,2.90],[1.10,3.05,1.20],34],
  ];
  for(const [tag,pos,tgt,fov] of cams){
    await pg.evaluate(({pos,tgt,fov})=>{
      const v=window.__twin,T=window.__THREE;
      v.controls.enabled=false; v.camera.up.set(0,1,0);
      v.camera.position.set(...pos); v.camera.lookAt(new T.Vector3(...tgt));
      v.camera.fov=fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(...tgt); v.camera.updateMatrixWorld(true);
    },{pos,tgt,fov});
    await new Promise(r=>setTimeout(r,380));
    await pg.screenshot({path:path.join(ROOT,OUT,`lc_${tag}.png`)});
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
