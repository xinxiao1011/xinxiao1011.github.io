// 沿 x 或 z 方向做剖面扫描，打印每个采样点的最高面高度与命中件
// 用法: node probe_profile.js x 0.18 0.42 -1.2356        (x 从 a 到 b，固定 z)
//       node probe_profile.js z -1.36 -1.10 0.3004        (z 从 a 到 b，固定 x)
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const ax=process.argv[2]||'x', a=+process.argv[3], b=+process.argv[4], fix=+process.argv[5];
(async()=>{await new Promise(r=>server.listen(9250,r));
const br=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await br.newPage();await pg.setViewport({width:800,height:600});
await pg.goto('http://127.0.0.1:9250/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,300));
console.log(await pg.evaluate((ax,a,b,fix)=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(4),L=[];
  const targets=[];v.scene.traverse(o=>{if(o.isMesh&&!/^补_盒台盒子/.test(o.name)&&o.name!=='FLOW_BOX')targets.push(o);});
  const rc=new THREE.Raycaster();
  const n=Math.round((b-a)/0.005);
  for(let i=0;i<=n;i++){
    const t=a+(b-a)*i/n;
    const x=ax==='x'?t:fix, z=ax==='x'?fix:t;
    rc.set(new THREE.Vector3(x,3.6,z),new THREE.Vector3(0,-1,0));
    const h=rc.intersectObjects(targets,false)[0];
    L.push((ax==='x'?'x='+f(x):'z='+f(z))+'   y='+(h?f(h.point.y):'--')+'   '+(h?(h.object.name||'?'):''));
  }
  return L.join('\n');
},ax,a,b,fix));
await br.close();server.close();})();
