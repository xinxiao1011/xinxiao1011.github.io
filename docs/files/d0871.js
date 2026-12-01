const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9286,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9286/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1200);
 // 先转到能看见 HMI 斜面的机位
 const xy=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,cam=v.camera,gp=v.hmiPanel;
   const p=new T.Vector3().setFromMatrixPosition(gp.matrixWorld);
   const n=new T.Vector3(0.8310,0.5562,0).normalize();
   cam.fov=30;cam.updateProjectionMatrix();
   cam.position.copy(p).addScaledVector(n,1.34);
   v.controls.target.copy(p);v.controls.update();cam.lookAt(p);
   cam.updateMatrixWorld(true);
   // 启动按钮世界坐标 → 屏幕像素
   const btn=v._hmiBtns[0];
   const wp=new T.Vector3(); btn.getWorldPosition(wp); wp.project(cam);
   return {x:(wp.x*0.5+0.5)*window.innerWidth, y:(-wp.y*0.5+0.5)*window.innerHeight};
 });
 await wait(500);
 await pg.mouse.click(xy.x, xy.y);
 await wait(1200);
 const st1=await pg.evaluate(()=>({s:window.__twin.flowAction.state()}));
 console.log('点击后: '+JSON.stringify(st1));
 await pg.screenshot({path:ROOT+'/_live_01_click.png'});
 // 等 18s 看流程一/二交接附近
 await wait(18000);
 const st2=await pg.evaluate(()=>({s:window.__twin.flowAction.state()}));
 console.log('18s: '+JSON.stringify(st2));
 await pg.screenshot({path:ROOT+'/_live_02_mid.png'});
 // 轮询到结束（最多 80s）
 let st=null;
 for(let i=0;i<80;i++){ await wait(1000);
   st=await pg.evaluate(()=>window.__twin.flowAction.state());
   if(!st.active) break; }
 console.log('结束: '+JSON.stringify(st));
 await pg.screenshot({path:ROOT+'/_live_03_done.png'});
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
