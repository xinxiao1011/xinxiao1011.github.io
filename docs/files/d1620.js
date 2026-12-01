const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9475;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:900000,userDataDir:path.join(os.tmpdir(),'wb115k_'+Date.now()),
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
   // 该点（x,z）处台体表面高度（相对台面 mm）
   const surf=(wx,wz)=>{ rc.set(new TH.Vector3(wx,TOP+0.4,wz),new TH.Vector3(0,-1,0));
     const h=rc.intersectObjects(tgt,true)[0]; return h? (h.point.y-TOP)/S : -999; };

   function audit(root,label){
     if(!root) return {label,err:'none'};
     root.updateMatrixWorld(true);
     const meshes=[]; root.traverse(o=>{ if(o.isMesh) meshes.push(o); });
     let n=0, bad=0; const pts=[];
     const tmp=new TH.Vector3();
     for(const m of meshes){
       const p=m.geometry.attributes.position, wm=m.matrixWorld;
       const step=Math.max(1,Math.floor(p.count/9000));
       for(let i=0;i<p.count;i+=step){
         tmp.fromBufferAttribute(p,i).applyMatrix4(wm);
         const dy=(tmp.y-TOP)/S;
         if(dy>0.4 || dy<-17.0) continue;          // 只看台板厚度带 0 ~ -17
         n++;
         const s=surf(tmp.x,tmp.z);
         if(s>-1.0 && s<0.5){ bad++; if(pts.length<6) pts.push([+((tmp.x+0.20527)/S).toFixed(0),+dy.toFixed(1),+((tmp.z-0.86750)/S).toFixed(0)]); }
       }
     }
     return {label,n,bad,pts};
   }
   const res=[];
   res.push(audit(v.gripSeated,'夹爪(最右位)'));
   res.push(audit(v.cupSeated,'吸盘(中间位)'));
   res.push(audit(v.sprayValve?v.sprayValve.group:null,'喷胶阀(最左位)'));
   return res;
 });
 console.log(JSON.stringify(o,null,1));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
