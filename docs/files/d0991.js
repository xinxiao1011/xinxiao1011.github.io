const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9443;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const S=2.386016545956327e-3;
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:600000,userDataDir:path.join(os.tmpdir(),'wb_p_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:900,height:700});
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,700));
 const o=await pg.evaluate(()=>{const v=window.__twin,TH=window.__THREE,g=v.sprayValve.group;
  g.updateMatrixWorld(true);
  return g.children.map(c=>{const bb=new TH.Box3().setFromObject(c);
   return {n:c.name.replace('喷胶阀 · ',''),z:[+bb.min.z.toFixed(4),+bb.max.z.toFixed(4)],y:[+bb.min.y.toFixed(4),+bb.max.y.toFixed(4)]};});});
 const seatZ=0.86820;
 o.forEach(r=>console.log(String(r.n).padEnd(10),'zMM',((r.z[0]-seatZ)/S).toFixed(1).padStart(7),((r.z[1]-seatZ)/S).toFixed(1).padStart(7),
   ' yMM',((r.y[0]-2.09157)/S).toFixed(1).padStart(7),((r.y[1]-2.09157)/S).toFixed(1).padStart(7)));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
