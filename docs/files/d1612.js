const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9480;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:900000,userDataDir:path.join(os.tmpdir(),'wb115a_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:900,height:700});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,700));
 const o=await pg.evaluate(()=>{
   const v=window.__twin, TH=window.__THREE, S=2.386016545956327e-3, TOP=2.1202, AZ=0.86865;
   const j=v.gripJaw;
   const mm=e=>{ const b=new TH.Box3().setFromObject(e);
     return {x:[+((b.min.x+0.20527)/S).toFixed(1),+((b.max.x+0.20527)/S).toFixed(1)],
             y:[+((b.min.y-TOP)/S).toFixed(1),+((b.max.y-TOP)/S).toFixed(1)],
             z:[+((b.min.z-AZ)/S).toFixed(1),+((b.max.z-AZ)/S).toFixed(1)]}; };
   const out={ jawN:mm(j.n), jawP:mm(j.p), grp:mm(v.gripSeated),
               shiftNmm:+(j.n.position.z/S).toFixed(1), shiftPmm:+(j.p.position.z/S).toFixed(1),
               gapNow:+j.gapNow.toFixed(2), gapTuck:+j.gapTuckMM.toFixed(2) };
   // 爪指顶点越界统计
   const st=[];
   for(const g of [j.n,j.p]){
     let n=0;
     g.traverse(m=>{ if(!m.isMesh) return;
       const p=m.geometry.attributes.position, idx=m.geometry.index, wm=m.matrixWorld;
       const t=new TH.Vector3();
       const step=Math.max(1,Math.floor(idx.count/3/3000));
       for(let k=0;k<idx.count;k+=3*step){
         t.fromBufferAttribute(p, idx.array[k]).applyMatrix4(wm);
         n++;
       }
     });
     st.push(n);
   }
   out.jawSampleCounts=st;

   /* ---- 台板实体穿插测试：沿抬升 0~140 mm，统计「件在台板厚度带内、且该 (x,z) 处台面是实心」的顶点 ---- */
   const tgt=[]; v.placeTable.traverse(o=>{ if(o.isMesh) tgt.push(o); });
   const rc=new TH.Raycaster(); rc.far=6;
   const cache=new Map();
   const surf=(wx,wz)=>{ const k=Math.round(wx*3000)+'_'+Math.round(wz*3000);
     if(cache.has(k)) return cache.get(k);
     rc.set(new TH.Vector3(wx,TOP+0.4,wz),new TH.Vector3(0,-1,0));
     const h=rc.intersectObjects(tgt,true)[0];
     const r=h?(h.point.y-TOP)/S:-999; cache.set(k,r); return r; };
   const pts=[]; const t3=new TH.Vector3();
   const grab=(root)=>{ root.traverse(m=>{ if(!m.isMesh) return;
     const p=m.geometry.attributes.position, idx=m.geometry.index, wm=m.matrixWorld;
     const triN=idx?idx.count/3:p.count/3;
     const step=Math.max(1,Math.floor(triN/2500));
     for(let k=0;k<triN;k+=step){
       const vi=idx?idx.array[k*3]:k*3;
       t3.fromBufferAttribute(p,vi).applyMatrix4(wm);
       pts.push([t3.x,t3.z,(t3.y-TOP)/S]);
     } }); };
   grab(j.n); grab(j.p);
   const jawPts=pts.length;
   const rows=[];
   for(let L=0;L<=140;L+=10){
     let bad=0;
     for(const [wx,wz,dy0] of pts){
       const dy=dy0+L;
       if(dy>0.4||dy<-17) continue;
       const sv=surf(wx,wz);
       if(sv>-1.0&&sv<0.5) bad++;
     }
     rows.push(L+':'+bad);
   }
   out.jawSweep=rows.join(' ')+'  (jawPts='+jawPts+')';

   const bodyPts=[]; const tmp2=pts; pts.length=0;
   grab(v.gripSeated.children.find(c=>c.name==='GRIP_BODY')||v.gripSeated);
   const bRows=[];
   for(let L=0;L<=140;L+=10){
     let bad=0;
     for(const [wx,wz,dy0] of pts){
       const dy=dy0+L;
       if(dy>0.4||dy<-17) continue;
       const sv=surf(wx,wz);
       if(sv>-1.0&&sv<0.5) bad++;
     }
     bRows.push(L+':'+bad);
   }
   out.bodySweep=bRows.join(' ');
   return out;
 });
 console.log(JSON.stringify(o,null,1));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
