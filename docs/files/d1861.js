const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9246,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:900000,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9246/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1400);
 const jump=async(seg,frac)=>pg.evaluate((seg,frac)=>{
   const v=window.__twin,fa=v.flowAction;
   if(fa.active)fa.stop();
   fa.reset(); fa.trigger();
   let g=0;
   while(fa.active&&g<20000){
     if(fa.stage===3&&fa.seg===seg&&(fa.t/(fa.state().segDur||1))>=frac)break;
     fa.update(0.02);g++;
   }
   fa.active=false;
   return {pos:fa.heat.position.toArray().map(n=>+n.toFixed(4)),rot:+fa.heat.rotation.z.toFixed(3),held:fa.heldHeat};
 },seg,frac);
 const shots=[
  ['_f4_01_push.png',4,0.70,[1.24,2.92,0.34],[0.91,2.36,-0.16],30],
  ['_f4_02_belt.png',7,0.55,[1.52,2.44,1.14],[0.94,2.06,0.42],30],
  ['_f4_03_scan.png',8,0.42,[1.56,2.36,1.22],[0.94,2.07,0.66],28],
  ['_f4_04_grab.png',11,0.90,[1.40,2.28,1.06],[0.92,2.12,0.72],28],
  ['_f4_05_calib.png',17,0.95,[0.03,2.33,1.16],[0.42,2.03,0.71],28],
  ['_f4_06_seat.png',24,0.10,[0.68,2.36,0.42],[0.53,2.03,-0.12],26],
  ['_f4_07_done.png',26,1.00,[1.58,2.66,1.32],[0.28,1.98,-0.12],32],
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
  await wait(420);
  await pg.screenshot({path:ROOT+'/'+n});
  console.log(n+' heat='+JSON.stringify(st));
 }
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
