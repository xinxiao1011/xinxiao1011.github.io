const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9770;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
const OUT='tools/qa/_scratch/round143';
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
  const pg=await b.newPage();
  await pg.setViewport({width:1040,height:760});
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1500));
  await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE;
    v.labelsVisible=false; try{ if(v.labelLayer) v.labelLayer.style.display='none'; }catch(e){}
    document.querySelectorAll('.topbar,.panel,.footer,.stage > *,.action-toast,#overlay').forEach(e=>{ if(e.tagName!=='CANVAS'&&!e.querySelector('canvas')) e.style.display='none'; });
    const cv=v.renderer.domElement; Object.assign(cv.style,{position:'fixed',left:'0',top:'0',width:'100vw',height:'100vh',zIndex:'0'});
    v.renderer.setSize(window.innerWidth,window.innerHeight,false);
    v.scene.background=new T.Color(0xf3f6f9);
    /* 只留结构铝 + 台面03，其余隐藏 */
    const o=v.scene.getObjectByName('工作台_台面03');
    const g=o.geometry.clone(); g.applyMatrix4(o.matrixWorld);
    const t03=new T.Mesh(g,new T.MeshStandardMaterial({color:0xa9b8c9,metalness:0.2,roughness:0.55,side:T.DoubleSide}));
    v.scene.add(t03);
    v.scene.traverse(x=>{ if(!x.isMesh) return; if(x===t03) return; if(/结构铝/.test(x.name||'')) { x.visible=false; return; } x.visible=false; });
    /* 四个候选中心：红球 */
    const C=[[1.285,1.331],[1.285,-2.559],[-1.437,1.333],[-1.437,-2.559]];
    C.forEach(([x,z],i)=>{
      const s=new T.Mesh(new T.SphereGeometry(0.045,20,14), new T.MeshStandardMaterial({color:0xe63946,emissive:0x8c0000,emissiveIntensity:0.5}));
      s.position.set(x,3.0,z); v.scene.add(s);
    });
    /* 台面（白色）当参照 */

  });
  const cams=[['iso',[6.6,7.4,6.2],[0,1.9,-0.6],45],['top',[0,9.6,-0.6],[0,0,-0.62],45],['low',[6.2,2.4,5.4],[0,2.9,-0.6],45]];
  for(const [tag,pos,tgt,fov] of cams){
    await pg.evaluate(({pos,tgt,fov})=>{
      const v=window.__twin,T=window.__THREE;
      v.controls.enabled=false; v.camera.up.set(0,1,0);
      v.camera.position.set(...pos); v.camera.lookAt(new T.Vector3(...tgt));
      v.camera.fov=fov; v.camera.updateProjectionMatrix();
      v.controls.target.set(...tgt); v.camera.updateMatrixWorld(true);
    },{pos,tgt,fov});
    await new Promise(r=>setTimeout(r,350));
    await pg.screenshot({path:path.join(ROOT,OUT,`mark_${tag}.png`)});
  }
  console.log('ok');
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
