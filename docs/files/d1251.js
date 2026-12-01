const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9245,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:900000,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1200,height:800});
 pg.on('pageerror',e=>console.log('[pageerror] '+e.message));
 await pg.goto('http://127.0.0.1:9245/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1200);
 const r=await pg.evaluate(()=>{
  const v=window.__twin,T=window.__THREE,fa=v.flowAction,f=n=>+n.toFixed(4),L=[];
  fa.trigger(); let g=0; while(fa.active&&g<12000){fa.update(0.02);g++;}
  v.scene.updateMatrixWorld(true);
  const vg=fa.valve;
  L.push(`valve group: name=${vg.name} pos=[${vg.position.toArray().map(f)}] rot=[${[vg.rotation.x,vg.rotation.y,vg.rotation.z].map(f)}] parent=${vg.parent&&vg.parent.name} mapU=${vg.matrixAutoUpdate}`);
  const bb=new T.Box3().setFromObject(vg); L.push(`  整体 bb y ${f(bb.min.y)}~${f(bb.max.y)}  x ${f(bb.min.x)}~${f(bb.max.x)}  z ${f(bb.min.z)}~${f(bb.max.z)}`);
  L.push('  子件:');
  vg.traverse(o=>{ if(!o.isMesh) return; const b2=new T.Box3().setFromObject(o);
    L.push(`    ${o.name} y ${f(b2.min.y)}~${f(b2.max.y)} vis=${o.visible}`); });
  return L.join('\n');
 });
 console.log(r);
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
