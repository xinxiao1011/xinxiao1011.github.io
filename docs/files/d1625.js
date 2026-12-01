const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9474;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:900000,userDataDir:path.join(os.tmpdir(),'wb115h_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:900,height:700});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,600));
 const o=await pg.evaluate(()=>{
   const v=window.__twin, TH=window.__THREE, S=2.386016545956327e-3;
   const TOP=2.1202, CX=-0.20527, CZ=0.86750;   // 最右位圆心
   // 只对 末端放置台 打射线（排除夹爪本身）
   const tgt=[]; v.placeTable.traverse(o=>{ if(o.isMesh) tgt.push(o); });
   if(v.gripSeated) v.gripSeated.visible=false;
   const rc=new TH.Raycaster(); rc.far=6;
   const rows=[];
   for(let x=-45;x<=45;x+=5){ let line='';
     for(let z=-60;z<=60;z+=4){
       const wx=CX+x*S, wz=CZ+z*S;
       rc.set(new TH.Vector3(wx,TOP+0.4,wz), new TH.Vector3(0,-1,0));
       const hit=rc.intersectObjects(tgt,true)[0];
       const dy = hit? (hit.point.y-TOP)/S : -999;
       let ch='.';
       if(dy>-0.6) ch='#';            // 台面高度（实心）
       else if(dy<-11 && dy>-13.5) ch='o';  // 沉槽底（-12）
       else if(dy<-900) ch=' ';       // 贯穿
       else if(dy<0) ch='+';
       line+=ch;
     }
     rows.push('x'+String(x).padStart(4)+' '+line);
   }
   // 沿 z 逐列找贯穿带
   const scan=[];
   for(let z=-60;z<=60;z+=2){
     let firstThroughZ=null;
     rc.set(new TH.Vector3(CX,TOP+0.4,CZ+z*S), new TH.Vector3(0,-1,0));
     const h=rc.intersectObjects(tgt,true)[0];
     scan.push(z+':'+((h?(h.point.y-TOP)/S:-999).toFixed(1)));
   }
   if(v.gripSeated) v.gripSeated.visible=true;
   return {rows:rows.join('\\n'),scan:scan.join(' ')};
 });
 console.log(o.rows);
 console.log('--- 中线 y 剖面（z: 相对台面 mm）---');
 console.log(o.scan);
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
