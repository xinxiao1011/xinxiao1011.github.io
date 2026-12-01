const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9478;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:900000,userDataDir:path.join(os.tmpdir(),'wb115w_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:900,height:700});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,600));
 const o=await pg.evaluate(()=>{
   const v=window.__twin, TH=window.__THREE, S=2.386016545956327e-3, TOP=2.1202;
   const tgt=[]; v.placeTable.traverse(o=>{ if(o.isMesh) tgt.push(o); });
   const rc=new TH.Raycaster(); rc.far=6;
   const surfCache=new Map();
   const surf=(wx,wz)=>{ const k=Math.round(wx*2000)+'_'+Math.round(wz*2000);
     if(surfCache.has(k)) return surfCache.get(k);
     rc.set(new TH.Vector3(wx,TOP+0.4,wz),new TH.Vector3(0,-1,0));
     const h=rc.intersectObjects(tgt,true)[0]; const r=h?(h.point.y-TOP)/S:-999;
     surfCache.set(k,r); return r; };

   // 采样件的顶点（相对表台的 x/z mm 与 y mm）
   function samples(root){
     if(!root) return null;
     root.updateMatrixWorld(true);
     if(!root.__dbg){ root.__dbg=1;
       const bb=new TH.Box3().setFromObject(root);
       console.log('DBG root='+root.name+' type='+(root.type)+' kids='+root.children.length
         +' bboxY['+((bb.min.y-TOP)/S).toFixed(1)+','+((bb.max.y-TOP)/S).toFixed(1)
         +'] bboxZ['+((bb.min.z-0.86750)/S).toFixed(1)+','+((bb.max.z-0.86750)/S).toFixed(1)+']');
     }
     const list=[]; const tmp=new TH.Vector3();
     root.traverse(m=>{ if(!m.isMesh) return;
       const p=m.geometry.attributes.position, wm=m.matrixWorld;
       const step=Math.max(1,Math.floor(p.count/4000));
       for(let i=0;i<p.count;i+=step){
         tmp.fromBufferAttribute(p,i).applyMatrix4(wm);
         list.push([tmp.x,tmp.z,(tmp.y-TOP)/S]);
       }
     });
     return list;
   }
   function sweep(list,label){
     const out=[];
     const dump={};
     for(let L=0;L<=200;L+=5){
       let bad=0,worst=0; const ex=[];
       for(const [wx,wz,dy0] of list){
         const dy=dy0+L;
         if(dy>0.4||dy<-17) continue;
         const s=surf(wx,wz);
         if(s>-1.0 && s<0.5){ bad++; const pen=s-dy; if(pen>worst) worst=pen;
           if(ex.length<2) ex.push('x'+((wx+0.20527)/S).toFixed(0)+' y'+dy.toFixed(1)+' z'+((wz-0.86750)/S).toFixed(0)+' p'+pen.toFixed(1)); }
       }
       if(L===0||L===70) dump[L]=ex.join(' | ');
       out.push(L+':'+bad+(bad?('/'+worst.toFixed(1)):''));
     }
     return label+' | '+out.join(' ')+'\n    L0: '+(dump[0]||'-')+'\n    L70: '+(dump[70]||'-');
     return label+' | '+out.join(' ');
   }
   const res=[];
   const jj=[]; if(v.gripJaw){ jj.push(...samples(v.gripJaw.n), ...samples(v.gripJaw.p)); }
   res.push(sweep(jj,'爪指(已收拢)'));
   res.push(sweep(samples(v.gripSeated),'夹爪整件'));
   res.push(sweep(samples(v.cupSeated),'吸盘'));
   res.push(sweep(samples(v.sprayValve?v.sprayValve.group:null),'喷胶'));
   return res;
 });
 o.forEach(l=>console.log(l));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
