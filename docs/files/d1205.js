const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(9297,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1000,height:700});
 await pg.goto('http://127.0.0.1:9297/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 const out=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   // 跑完流程
   fa.trigger(); let g=0; while(fa.active&&g<30000){fa.update(0.02);g++;}
   const f=n=>(+n).toFixed(4);
   const bb=o=>{const x=new T.Box3().setFromObject(o);return `min(${f(x.min.x)},${f(x.min.y)},${f(x.min.z)}) max(${f(x.max.x)},${f(x.max.y)},${f(x.max.z)})`;};
   const res={lid:bb(fa.lid),chip:bb(fa.chip),lidPos:null,chipPos:null};
   const lp=new T.Vector3(); fa.lid.getWorldPosition(lp); res.lidPos=`${f(lp.x)},${f(lp.y)},${f(lp.z)}`;
   const cp=new T.Vector3(); fa.chip.getWorldPosition(cp); res.chipPos=`${f(cp.x)},${f(cp.y)},${f(cp.z)}`;
   // 从正上方竖直向下打射线，看是谁挡住
   const vis=o=>{let p=o;while(p){if(!p.visible)return false;p=p.parent;}return true;};
   const rc=new T.Raycaster();
   const probes=[[0.414,-0.122],[0.533,-0.122],[0.300,-0.122],[0.414,0.10],[0.414,-0.35]];
   res.rays=probes.map(([x,z])=>{
     rc.set(new T.Vector3(x,4.2,z),new T.Vector3(0,-1,0));
     const hs=rc.intersectObjects(v.scene.children,true).filter(h=>vis(h.object));
     return `(${x},${z}) -> `+hs.slice(0,3).map(h=>`${h.object.name||h.object.userData.cn||'?'}@y=${f(h.point.y)}`).join(' | ');
   });
   return res;
 });
 console.log(JSON.stringify(out,null,1));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
