const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9253,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:800,height:600});
await pg.goto('http://127.0.0.1:9253/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,300));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(4),L=[];
  const targets=[];v.scene.traverse(o=>{if(o.isMesh&&!/^补_盒台盒子/.test(o.name))targets.push(o);});
  const rc=new THREE.Raycaster();
  const cx=0.3004, cz=-1.2356, h=0.0549-0.002;
  for(let i=0;i<5;i++){ let row=[];
    for(let j=0;j<5;j++){
      const x=cx-h+2*h*i/4, z=cz-h+2*h*j/4;
      rc.set(new THREE.Vector3(x,3.6,z),new THREE.Vector3(0,-1,0));
      const hit=rc.intersectObjects(targets,false)[0];
      row.push((hit?f(hit.point.y):'--')+'@'+((hit&&hit.object.name)||'?').slice(0,10));
    } L.push('  '+row.join('  ')); }
  return L.join('\n');
}));
await b.close();server.close();})();
