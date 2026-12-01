/* 单件正投影出图（正交相机，无透视）—— 用于和实物特写做比例比对 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9772;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
const OUT='tools/qa/_scratch/round143';
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
  const pg=await b.newPage();
  await pg.setViewport({width:760,height:1000});
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1800));
  await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE;
    v.labelsVisible=false; try{ if(v.labelLayer) v.labelLayer.style.display='none'; }catch(e){}
    document.querySelectorAll('.topbar,.panel,.footer,.stage > *,.action-toast,#overlay').forEach(e=>{ if(e.tagName!=='CANVAS'&&!e.querySelector('canvas')) e.style.display='none'; });
    const cv=v.renderer.domElement; Object.assign(cv.style,{position:'fixed',left:'0',top:'0',width:'100vw',height:'100vh',zIndex:'0'});
    v.renderer.setSize(window.innerWidth,window.innerHeight,false);
    v.scene.background=new T.Color(0xf7f8fa);
    const g=v.lightCurtains[0].group;
    v.scene.traverse(o=>{ if(o.isMesh){ o.visible=false; } });
    g.traverse(o=>{ if(o.isMesh) o.visible=true; });
    /* 正交相机：正对感光窗（局部 +z 在旋转后指向 −x，所以相机放在 −x 侧） */
    const bb=new T.Box3().setFromObject(g), c=bb.getCenter(new T.Vector3()), s=bb.getSize(new T.Vector3());
    const H=Math.max(s.x,s.y,s.z)*1.12, W=H*window.innerWidth/window.innerHeight;
    const cam=new T.OrthographicCamera(-W/2,W/2,H/2,-H/2,0.01,10);
    cam.position.set(c.x-3, c.y, c.z);
    cam.lookAt(c); cam.up.set(0,1,0); cam.updateMatrixWorld(true);
    v.camera=cam;                 /* 直接换掉主相机，否则渲染循环会覆盖 */
    v.__ortho=cam;
    console.log('size', s.x.toFixed(3), s.y.toFixed(3), s.z.toFixed(3));
  });
  await new Promise(r=>setTimeout(r,400));
  await pg.screenshot({path:path.join(ROOT,OUT,'lc_ortho_front.png')});
  await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE; const g=v.lightCurtains[0].group;
    const bb=new T.Box3().setFromObject(g), c=bb.getCenter(new T.Vector3()), s=bb.getSize(new T.Vector3());
    const H=Math.max(s.x,s.y,s.z)*1.12, W=H*window.innerWidth/window.innerHeight;
    const cam=new T.OrthographicCamera(-W/2,W/2,H/2,-H/2,0.01,10);
    cam.position.set(c.x, c.y, c.z+3); cam.lookAt(c); cam.up.set(0,1,0); cam.updateMatrixWorld(true);
    v.camera=cam; v.__ortho=cam;
  });
  await new Promise(r=>setTimeout(r,400));
  await pg.screenshot({path:path.join(ROOT,OUT,'lc_ortho_side.png')});
  console.log('ok');
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
