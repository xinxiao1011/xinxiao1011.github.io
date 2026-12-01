/* 查默认机位下几个屏幕点打到谁 —— 定位那块「发白的大面」 */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
 const pg=await b.newPage(); await pg.setViewport({width:1600,height:900});
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2500));
 const out=await pg.evaluate(()=>{
  const T=window.__THREE, v=window.__twin;
  const r=new T.Raycaster();
  const pts=[[0.12,0.75],[0.20,0.62],[0.28,0.85],[0.10,0.45],[0.5,0.9],[0.85,0.8],[0.75,0.35]];
  const res=[];
  for(const [u,vv] of pts){
    r.setFromCamera(new T.Vector2(u*2-1, -(vv*2-1)), v.camera);
    const hits=r.intersectObject(v.scene, true).filter(h=>h.object.isMesh && h.object.visible);
    const h=hits[0];
    res.push({u,v:vv, obj:h?h.object.name||'(noname)':'-', dist:h?+h.distance.toFixed(2):0,
      pt:h?h.point.toArray().map(n=>+n.toFixed(2)):null,
      mat:h&&h.object.material?{col:h.object.material.color?h.object.material.color.getHexString():'-',type:h.object.material.type}:null});
  }
  return {cam:v.camera.position.toArray().map(n=>+n.toFixed(2)), res};
 });
 console.log('CAM',JSON.stringify(out.cam));
 out.res.forEach(r=>console.log(JSON.stringify(r)));
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
