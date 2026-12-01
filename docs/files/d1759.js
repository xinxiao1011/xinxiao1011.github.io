/* 只看 台面03：四视图 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9763;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
const OUT='tools/qa/_scratch/round143';
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
  const pg=await b.newPage();
  await pg.setViewport({width:1000,height:760});
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1500));
  const info=await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE;
    v.labelsVisible=false; try{ if(v.labelLayer) v.labelLayer.style.display='none'; }catch(e){}
    document.querySelectorAll('.topbar,.panel,.footer,.stage > *,.action-toast,#overlay').forEach(e=>{ if(e.tagName!=='CANVAS'&&!e.querySelector('canvas')) e.style.display='none'; });
    const cv=v.renderer.domElement;
    Object.assign(cv.style,{position:'fixed',left:'0',top:'0',width:'100vw',height:'100vh',zIndex:'0'});
    v.renderer.setSize(window.innerWidth,window.innerHeight,false);
    v.scene.background=new T.Color(0xf3f6f9);
    /* 把 台面03 抠出来单独渲染：它的顶点已烘进 BATCH_新_结构铝，用 ROI 无法区分，
       所以直接把 BATCH 隐藏，用 台面03 原始几何 + matrixWorld 建一个可见副本 */
    const o=v.scene.getObjectByName('工作台_台面03');
    const g=o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const m=new T.Mesh(g,new T.MeshStandardMaterial({color:0x9fb2c6,metalness:0.2,roughness:0.55,side:T.DoubleSide}));
    m.name='__T03';
    v.scene.add(m);
    v.scene.traverse(x=>{ if(!x.isMesh) return; if(x===m) return; x.visible=false; });
    const bb=new T.Box3().setFromObject(m);
    window.__bb=bb;
    return {min:bb.min.toArray().map(n=>+n.toFixed(3)),max:bb.max.toArray().map(n=>+n.toFixed(3))};
  });
  console.log('台面03 包围盒', JSON.stringify(info));
  const cams=[
    ['iso',[3.2,3.6,3.4],[0,2.4,-0.6],40],
    ['front',[0,2.6,4.6],[0,2.6,-0.6],40],
    ['left',[-4.6,2.6,0],[0,2.6,-0.6],40],
    ['top',[0,6.2,-0.6],[0,0,-0.6],40],
  ];
  for(const [tag,pos,tgt,fov] of cams){
    await pg.evaluate(({pos,tgt,fov})=>{
      const v=window.__twin,T=window.__THREE;
      v.controls.enabled=false; v.camera.up.set(0,1,0);
      v.camera.position.set(...pos); v.camera.lookAt(new T.Vector3(...tgt));
      v.camera.fov=fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(...tgt); v.camera.updateMatrixWorld(true);
    },{pos,tgt,fov});
    await new Promise(r=>setTimeout(r,350));
    await pg.screenshot({path:path.join(ROOT,OUT,`t03_${tag}.png`)});
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
