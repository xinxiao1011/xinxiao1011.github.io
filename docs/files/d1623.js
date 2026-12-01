const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9485;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:600000,userDataDir:path.join(os.tmpdir(),'wb_fc_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:800,height:600});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(700);
 await pg.evaluate(()=>{
   const v=window.__twin;
   v.setAnimationPlaying(false);
   const tgt=[]; v.placeTable.traverse(o=>{ if(o.isMesh) tgt.push(o); });
   window.__tgt=tgt;
   window.__clip=()=>{
     const TH=window.__THREE, S=2.386016545956327e-3, TOP=2.1202;
     const rc=new TH.Raycaster(); rc.far=6;
     const cache=new Map();
     const surf=(wx,wz)=>{ const k=Math.round(wx*3000)+'_'+Math.round(wz*3000);
       if(cache.has(k)) return cache.get(k);
       rc.set(new TH.Vector3(wx,TOP+0.4,wz),new TH.Vector3(0,-1,0));
       const h=rc.intersectObjects(window.__tgt,true)[0];
       const r=h?(h.point.y-TOP)/S:-999; cache.set(k,r); return r; };
     const j=v.gripJaw; if(!j) return null;
     let bad=0, worst=0; const t=new TH.Vector3();
     for(const g of [j.n,j.p]) g.traverse(m=>{ if(!m.isMesh) return;
       const p=m.geometry.attributes.position, idx=m.geometry.index, wm=m.matrixWorld;
       const triN=idx?idx.count/3:p.count/3;
       const step=Math.max(1,Math.floor(triN/1200));
       for(let k=0;k<triN;k+=step){
         const vi=idx?idx.array[k*3]:k*3;
         t.fromBufferAttribute(p,vi).applyMatrix4(wm);
         const dy=(t.y-TOP)/S;
         if(dy>0.4||dy<-17) continue;
         const sv=surf(t.x,t.z);
         if(sv>-1.0&&sv<0.5){ bad++; const pen=sv-dy; if(pen>worst) worst=pen; }
       } });
     const j6=v.flowAction.rigs.J6.getWorldPosition(new TH.Vector3());
     return {t:+v.flowAction.elapsed.toFixed(2), seg:v.flowAction.seg, gap:+j.gapNow.toFixed(1),
             j6y:+(((j6.y-TOP)/S)).toFixed(0), bad, worst:+worst.toFixed(1)};
   };
   window.__twin.flowAction.trigger();
 });
 const t0=Date.now(); const rows=[];
 for(let i=0;i<40;i++){
   const need=2400+i*150-(Date.now()-t0); if(need>0) await wait(need);
   const o=await pg.evaluate(()=>window.__clip());
   if(o) rows.push(o);
 }
 let maxBad=0,maxPen=0;
 for(const r of rows){ if(r.bad>maxBad) maxBad=r.bad; if(r.worst>maxPen) maxPen=r.worst; }
 console.log('穿台板帧: '+rows.filter(r=>r.bad>0).length+'/'+rows.length+'  maxBad='+maxBad+'  maxPen='+maxPen+' mm');
 rows.filter(r=>r.bad>0).slice(0,10).forEach(r=>console.log(JSON.stringify(r)));
 console.log('--- 抽样 ---');
 rows.filter((r,i)=>i%4===0).forEach(r=>console.log(JSON.stringify(r)));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
