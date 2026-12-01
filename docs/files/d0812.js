const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9135,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9135/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async()=>{
  const v=window.__twin;
  const THREE=await import('/lib/three.module.min.js');
  const names=['工作台_工装04','机械臂_大臂02','机械臂_大臂01','机械臂_前臂02'];
  v.setAnimationPlaying(true);
  const snap=()=>{
    v.scene.updateMatrixWorld(true);
    const o={};
    for(const n of names){
      const m=v.root.getObjectByName(n); if(!m)continue;
      const bb=new THREE.Box3().setFromObject(m);
      o[n]={min:[+bb.min.x.toFixed(3),+bb.min.y.toFixed(3),+bb.min.z.toFixed(3)],max:[+bb.max.x.toFixed(3),+bb.max.y.toFixed(3),+bb.max.z.toFixed(3)]};
    }
    for(const r of ['RIG_J1','RIG_J2']){
      const g=v.root.getObjectByName(r);
      o[r]=g?[+g.rotation.x.toFixed(3),+g.rotation.y.toFixed(3),+g.rotation.z.toFixed(3)]:null;
    }
    o.t=+v.mixer.time.toFixed(2);
    return o;
  };
  const frames=[];
  for(let i=0;i<5;i++){frames.push(snap());await new Promise(r=>setTimeout(r,900));}
  v.setAnimationPlaying(false);
  // 动画轨道清单
  const tracks=[];(v.animations||[]).forEach(c=>c.tracks.forEach(t=>tracks.push(t.name)));
  return {frames,tracks};
});
console.log('TRACKS', out.tracks.slice(0,12).join(' | '), '... total', out.tracks.length);
for(const f of out.frames){
  console.log('t='+f.t, 'J1rot', JSON.stringify(f.RIG_J1), 'J2rot', JSON.stringify(f.RIG_J2));
  for(const n of ['工作台_工装04','机械臂_大臂02','机械臂_大臂01','机械臂_前臂02'])
    if(f[n]) console.log('   ',n.padEnd(12),'min',f[n].min.join(','),' max',f[n].max.join(','));
}
await b.close();server.close();})();
