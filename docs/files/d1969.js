const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9244,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:900000,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9244/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1400);
 const jump=async(seg,frac)=>{
  return pg.evaluate((seg,frac)=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   if(fa.active)fa.stop();
   fa.reset(); fa.trigger();
   let g=0;
   while(fa.active&&g<20000){
     if(fa.stage===3&&fa.seg===seg&&(fa.t/(fa.state().segDur||1))>=frac)break;
     fa.update(0.02);g++;
   }
   fa.active=false;
   return {seg:fa.seg,t:+fa.t.toFixed(2),pos:fa.heat.position.toArray().map(n=>+n.toFixed(4)),rot:+fa.heat.rotation.z.toFixed(4)};
  },seg,frac);
 };
 // 染色：散热器亮红、斜台亮青
 await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE;
   const o=v.heatSink;
   o.material=new T.MeshStandardMaterial({color:0xff2222,emissive:0x550000,roughness:0.4,metalness:0.1});
   const cal=v.root.getObjectByName('工作台_工装105');
   if(cal) cal.material=new T.MeshStandardMaterial({color:0x22ddff,emissive:0x004455,roughness:0.5,metalness:0.2});
   const deck=v.root.getObjectByName('工作台_台面04');
   if(deck) deck.material=new T.MeshStandardMaterial({color:0x33ff88,emissive:0x003311,roughness:0.6,metalness:0.1});
 });
 const shots=[
  ['_t4_calib_top.png',17,0.95,[0.42,2.62,0.72],[0.42,2.02,0.71],26],
  ['_t4_calib_iso.png',17,0.95,[0.02,2.34,1.18],[0.42,2.03,0.71],28],
  ['_t4_seat.png',24,0.10,[0.56,2.42,0.42],[0.53,2.03,-0.12],26],
  ['_t4_push.png',5,0.30,[1.24,2.92,0.34],[0.91,2.36,-0.16],30],
  ['_t4_push2.png',4,0.70,[1.24,2.92,0.34],[0.91,2.36,-0.16],30],
  ['_t4_push3.png',3,0.95,[1.24,2.92,0.34],[0.91,2.36,-0.16],30],
  ['_t4_belt.png',7,0.55,[1.50,2.40,1.10],[0.93,2.05,0.40],30],
 ];
 for(const [n,seg,frac,cp,ct,fv] of shots){
  const st=await jump(seg,frac);
  await pg.evaluate((cp,ct,fv)=>{
    const v=window.__twin,cam=v.camera;
    cam.fov=fv;cam.updateProjectionMatrix();cam.position.set(cp[0],cp[1],cp[2]);
    v.controls.minDistance=0.01;v.controls.maxDistance=300;
    v.controls.target.set(ct[0],ct[1],ct[2]);v.controls.update();cam.lookAt(ct[0],ct[1],ct[2]);
    cam.updateMatrixWorld(true);
  },cp,ct,fv);
  await wait(400);
  await pg.screenshot({path:ROOT+'/'+n});
  console.log(n+' → heat '+JSON.stringify(st));
 }
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
