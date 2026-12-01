// 真实点击「启动」跑完三段 + 复位后第二轮
const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9298,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9298/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1200);
 // 转到能看见 HMI 的机位并算启动按钮像素坐标
 const xy=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,cam=v.camera,gp=v.hmiPanel;
   const p=new T.Vector3().setFromMatrixPosition(gp.matrixWorld);
   const n=new T.Vector3(0.8310,0.5562,0).normalize();
   cam.fov=30;cam.updateProjectionMatrix();
   cam.position.copy(p).addScaledVector(n,1.34);
   v.controls.target.copy(p);v.controls.update();cam.lookAt(p);cam.updateMatrixWorld(true);
   const btn=v._hmiBtns[0]; const wp=new T.Vector3(); btn.getWorldPosition(wp); wp.project(cam);
   return {x:(wp.x*0.5+0.5)*window.innerWidth, y:(-wp.y*0.5+0.5)*window.innerHeight};
 });
 await wait(400);
 await pg.mouse.click(xy.x, xy.y);
 await wait(1500);
 console.log('点击后: '+JSON.stringify(await pg.evaluate(()=>window.__twin.flowAction.state())));
 await pg.screenshot({path:ROOT+'/_f3_live_01_click.png'});
 // 轮询到流程三开始
 let s=null;
 for(let i=0;i<70;i++){ await wait(1000);
   s=await pg.evaluate(()=>window.__twin.flowAction.state());
   if(s.stage===2) break;
 }
 console.log('进入流程三: '+JSON.stringify(s));
 await wait(6000);
 s=await pg.evaluate(()=>window.__twin.flowAction.state());
 console.log('流程三中: '+JSON.stringify(s));
 await pg.screenshot({path:ROOT+'/_f3_live_02_glue.png'});
 // 等到结束
 for(let i=0;i<40;i++){ await wait(1000);
   s=await pg.evaluate(()=>window.__twin.flowAction.state());
   if(!s.active) break; }
 console.log('结束: '+JSON.stringify(s));
 await pg.screenshot({path:ROOT+'/_f3_live_03_done.png'});
 // 第二轮：复位 + 直接 trigger（快进），比对落位
 const r2=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   fa.reset(); const p1=fa.valve.position.toArray().map(n=>+n.toFixed(4));
   fa.trigger(); let g=0; while(fa.active&&g<80000){fa.update(0.02);g++;}
   fa.active=false;
   const bb=(o)=>{const b=new T.Box3().setFromObject(o);return [+b.min.y.toFixed(4),+b.max.y.toFixed(4)];};
   return {startPos:p1, state:fa.state(), valve:fa.valve.position.toArray().map(n=>+n.toFixed(4)),
     valveBB:bb(fa.valve), chipBB:bb(fa.chip), glue:fa.glueSegs.every(s=>s.visible&&s.scale.x>0.99)};
 });
 console.log('第二轮: '+JSON.stringify(r2));
 console.log('pageerror: '+(errs.length?errs.join(' | '):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
