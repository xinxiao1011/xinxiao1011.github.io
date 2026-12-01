const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
  fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'});s.end(d);});});
(async()=>{
  await new Promise(r=>server.listen(8936,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
  const pg=await b.newPage(); await pg.setViewport({width:1400,height:900});
  await pg.goto('http://127.0.0.1:8936/index.html',{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
  await new Promise(r=>setTimeout(r,600));
  const shots = [
    ['s_rear',  [0.9, 0.55, 1.0], [0, 0, 0]],
    ['s_front', [-0.1, 0.30, -1.25], [0, 0, 0]],
    ['s_grip',  [0.8, -0.25, -0.9], [0.1, 0.05, 0]]
  ];
  for (const [nm,dir,tgt] of shots){
    await pg.evaluate((dir,tgt)=>{
      const v=window.__twin;
      const box=v.modelBox, c=box.getCenter(v.camera.position.clone()), sz=box.getSize(v.camera.position.clone());
      const R=Math.max(sz.x,sz.y,sz.z)*1.15;
      v.camera.position.set(c.x+dir[0]*R, c.y+dir[1]*R, c.z+dir[2]*R);
      v.controls.target.set(c.x+tgt[0]*sz.x, c.y+tgt[1]*sz.y, c.z+tgt[2]*sz.z);
      v.controls.update();
    }, dir, tgt);
    await new Promise(r=>setTimeout(r,700));
    await pg.screenshot({path:path.join(ROOT,'_checks',nm+'.png')});
    console.log('SHOT',nm);
  }
  await b.close(); server.close();
})();
