const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(9298,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1200,height:820});
 pg.on('pageerror',e=>console.log('[pageerror] '+e.message));
 await pg.goto('http://127.0.0.1:9298/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await new Promise(r=>setTimeout(r,900));
 await pg.evaluate(()=>{const v=window.__twin; v.labelsVisible=false; if(v.labelLayer)v.labelLayer.style.display='none';});
 const camSet=async(t,h,pos)=>{await pg.evaluate(({t,h,pos})=>{const v=window.__twin,cam=v.camera;
   const d=Math.hypot(pos[0]-t[0],pos[1]-t[1],pos[2]-t[2]);
   cam.fov=2*Math.atan((h/2)/d)*180/Math.PI; cam.updateProjectionMatrix();
   cam.position.set(pos[0],pos[1],pos[2]); v.controls.target.set(t[0],t[1],t[2]); v.controls.update();
   cam.lookAt(t[0],t[1],t[2]);},{t,h,pos}); await new Promise(r=>setTimeout(r,300));};
 const jump=(stage,seg)=>pg.evaluate(({stage,seg})=>{
   const fa=window.__twin.flowAction; if(fa.active)fa.stop(); fa.trigger();
   let g=0; while(fa.active&&g<20000){ if(fa.stage===stage&&fa.seg===seg)break; if(fa.stage>stage)break; fa.update(0.02); g++; }
   const st=fa.state(); fa.active=false; return st;},{stage,seg});
 // 静止态：台板腹下（低角度仰视）
 await camSet([-0.443,1.93,0.90],0.52,[-1.05,1.62,1.62]);
 await pg.screenshot({path:ROOT+'/_v_idle.png'});
 // 板外对准
 await jump(1,2);
 await camSet([-0.443,1.90,1.05],0.55,[-1.02,1.66,1.80]);
 await pg.screenshot({path:ROOT+'/_v_out.png'});
 // 伸入板下
 await jump(1,3);
 await camSet([-0.443,1.90,0.95],0.55,[-1.02,1.64,1.70]);
 await pg.screenshot({path:ROOT+'/_v_in.png'});
 // 退出（吸盘已挂）
 await jump(1,4);
 await camSet([-0.443,1.95,1.00],0.60,[-1.06,1.74,1.78]);
 await pg.screenshot({path:ROOT+'/_v_picked.png'});
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
