const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9296,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>{errs.push(e.message);});
 await pg.goto('http://127.0.0.1:9296/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1000);
 const info=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   fa.trigger(); let g=0; while(fa.active&&g<30000){fa.update(0.02);g++;}
   v.scene.updateMatrixWorld(true);
   const f=n=>(+n).toFixed(4);
   const bb=o=>{const x=new T.Box3().setFromObject(o);return `x[${f(x.min.x)},${f(x.max.x)}] y[${f(x.min.y)},${f(x.max.y)}] z[${f(x.min.z)},${f(x.max.z)}]`;};
   // 扫描盖子台区域的所有顶面（y≈2.00~2.03，x 0.1~0.75，z -0.35~0.1）
   const hits=[];
   v.scene.traverse(o=>{ if(!o.isMesh||!o.geometry)return;
     const bx=new T.Box3().setFromObject(o);
     if(bx.max.y<2.005||bx.min.y>2.035)return;
     if(bx.max.x<0.10||bx.min.x>0.78)return;
     if(bx.max.z<-0.36||bx.min.z>0.12)return;
     hits.push(`${o.name||o.userData.cn||'?'} ${bb(o)}`);
   });
   return {lid:bb(fa.lid), chip:bb(fa.chip), box:bb(fa.box), hits:[...new Set(hits)]};
 });
 console.log(JSON.stringify(info,null,1));

 // 三个候选机位
 const shots=[
   ['_s71_top.png',  ()=>{}, null],
 ];
 const camPlan=[
   ['_s71_top.png',   [0.412,2.70,-0.10], [0.412,2.010,-0.122], 20],
   ['_s71_front.png', [0.412,2.36, 0.62], [0.412,2.010,-0.122], 26],
   ['_s71_iso.png',   [1.05,2.62, 0.50],  [0.400,2.010,-0.122], 24],
 ];
 for(const [name,pos,tgt,fov] of camPlan){
   await pg.evaluate((p,t,fv)=>{const v=window.__twin,cam=v.camera;
     cam.fov=fv; cam.updateProjectionMatrix(); cam.position.set(p[0],p[1],p[2]);
     v.controls.target.set(t[0],t[1],t[2]); v.controls.update();
     cam.lookAt(t[0],t[1],t[2]);}, pos,tgt,fov);
   await wait(400);
   await pg.screenshot({path:ROOT+'/'+name});
 }
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
