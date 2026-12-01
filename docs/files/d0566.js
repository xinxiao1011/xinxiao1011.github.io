const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9295,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9295/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(900);
 const d=await pg.evaluate(()=>{
   const v=window.__twin,T=window.__THREE,fa=v.flowAction;
   const f=n=>(+n).toFixed(4);
   const chain=o=>{const a=[];let p=o;while(p){a.push(p.name||p.type);p=p.parent;}return a.join(' < ');};
   const before={lidKids:fa.lid.children.length};
   fa.trigger(); let g=0; while(fa.active&&g<30000){fa.update(0.02);g++;}
   v.scene.updateMatrixWorld(true);
   const lidKid=fa.lid.children[0];
   const out={before,
     lidGroupPos:fa.lid.position.toArray().map(f),
     lidGroupVisible:fa.lid.visible,
     lidKids:fa.lid.children.length,
     kidChain:lidKid?chain(lidKid):null,
     kidLocalPos:lidKid?lidKid.position.toArray().map(f):null,
     kidMAU:lidKid?lidKid.matrixAutoUpdate:null,
     kidMWAU:lidKid?lidKid.matrixWorldAutoUpdate:null,
     kidWorld:(()=>{if(!lidKid)return null;const p=new T.Vector3();lidKid.getWorldPosition(p);return p.toArray().map(f);})(),
     lidBB:(()=>{const x=new T.Box3().setFromObject(fa.lid);return [x.min.toArray().map(f),x.max.toArray().map(f)];})(),
     chipBB:(()=>{const x=new T.Box3().setFromObject(fa.chip);return [x.min.toArray().map(f),x.max.toArray().map(f)];})(),
     chipKidWorld:(()=>{const k=fa.chip.children[0];if(!k)return null;const p=new T.Vector3();k.getWorldPosition(p);return p.toArray().map(f);})(),
     boxInScene:fa.boxLid?chain(fa.boxLid):null,
   };
   // 染色
   const red=new T.MeshBasicMaterial({color:0xff2d55});
   const cyan=new T.MeshBasicMaterial({color:0x00e5ff});
   fa.lid.traverse(o=>{if(o.isMesh)o.material=red;});
   fa.chip.traverse(o=>{if(o.isMesh)o.material=cyan;});
   return out;
 });
 console.log(JSON.stringify(d,null,1));
 await pg.evaluate(()=>{const v=window.__twin,cam=v.camera;
   cam.fov=30;cam.updateProjectionMatrix();cam.position.set(0.9,3.2,0.55);
   v.controls.target.set(0.45,2.02,-0.05);v.controls.update();cam.lookAt(0.45,2.02,-0.05);});
 await wait(400); await pg.screenshot({path:ROOT+'/_dbg71_tint.png'});
 await pg.evaluate(()=>{const v=window.__twin,cam=v.camera;
   cam.fov=45;cam.updateProjectionMatrix();cam.position.set(3.4,3.9,2.2);
   v.controls.target.set(0.3,1.9,0.2);v.controls.update();cam.lookAt(0.3,1.9,0.2);});
 await wait(400); await pg.screenshot({path:ROOT+'/_dbg71_tint_wide.png'});
 console.log('err: '+(errs.length?errs.join('|'):'无'));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
