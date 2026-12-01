const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9233,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1200,height:800});
 pg.on('pageerror',e=>console.log('[pageerror] '+e.message));
 await pg.goto('http://127.0.0.1:9233/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await wait(1000);
 const r=await pg.evaluate(()=>{
  const v=window.__twin,T=window.__THREE,f=n=>+n.toFixed(4),L=[];
  const rc=new T.Raycaster();
  const batches=v.batches||[];
  L.push('batches: '+(batches.map(b=>b.name+'('+(b.count||0)+')').join(', ')||'none'));
  // 从台内朝 +z 打 BATCH 全集
  const shoot=(x,y,z0,dir)=>{
    rc.set(new T.Vector3(x,y,z0),dir);
    const hits=rc.intersectObjects(batches.length?batches:v.scene.children,true).filter(h=>h.object.isMesh);
    return hits.slice(0,6).map(h=>[h.object.name, f(h.point.x),f(h.point.y),f(h.point.z)]);
  };
  L.push('+z @(0.907,2.055,-0.45): '+JSON.stringify(shoot(0.907,2.055,-0.45,new T.Vector3(0,0,1))));
  L.push('+z @(0.907,2.055,-0.30): '+JSON.stringify(shoot(0.907,2.055,-0.30,new T.Vector3(0,0,1))));
  L.push('-x @(1.15,2.055,-0.165): '+JSON.stringify(shoot(1.15,2.055,-0.165,new T.Vector3(-1,0,0))));
  L.push('+y @(0.907,1.9,-0.165): '+JSON.stringify(shoot(0.907,1.9,-0.165,new T.Vector3(0,1,0))));
  // 找散热器在 BATCH 里的三角形范围（用几何顶点筛）
  const bb=new T.Box3(new T.Vector3(0.855,2.020,-0.215),new T.Vector3(0.960,2.092,-0.115));
  batches.forEach(bm=>{
    const g=bm.geometry; if(!g||!g.attributes.position) return;
    const pos=g.attributes.position; let cnt=0;
    for(let i=0;i<pos.count;i++){ const p=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(bm.matrixWorld);
      if(bb.containsPoint(p)) cnt++; }
    if(cnt) L.push(`${bm.name}: 落在散热器盒内的顶点 ${cnt}`);
  });
  // 散热器原件的父级状态
  const g10=v.scene.getObjectByName('工作台_工装10');
  L.push('工装10: '+(g10?`visible=${g10.visible} parent=${g10.parent&&g10.parent.name} tris=${g10.geometry?g10.geometry.attributes.position.count/3:0}`:'不存在'));
  L.push('stageChip 在场景: '+(v.stageChip?v.stageChip.parent&&v.stageChip.parent.name:'null'));
  return L.join('\n');
 });
 console.log(r);
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
