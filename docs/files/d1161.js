// 探测当前面板左边（-z方向）区域的所有几何，找斜面
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9204,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9204/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  // 遍历 root 所有 mesh（含 batch），找 z 在 [-3.2, -2.3] 范围内的（面板左边）
  const hits=[];
  v.root.traverse(o=>{
    if(o.isMesh && o.geometry){
      const bb=new THREE.Box3().setFromObject(o);
      if(bb.isEmpty())return;
      const c=bb.getCenter(new THREE.Vector3());
      if(c.z < -2.3 && c.z > -3.5){
        const s=bb.getSize(new THREE.Vector3());
        hits.push({name:o.name||o.parent?.name||'?', c:[c.x,c.y,c.z], s:[s.x,s.y,s.z]});
      }
    }
  });
  // 按 x 聚类找大结构
  L.push(`左边区域(z∈[-3.5,-2.3]) mesh数=${hits.length}`);
  // 输出尺寸较大的（可能是斜面）
  hits.sort((a,b)=>(b.s[0]*b.s[1]*b.s[2])-(a.s[0]*a.s[1]*a.s[2]));
  for(const h of hits.slice(0,25)) L.push(`${h.name}: c=(${f(h.c[0])},${f(h.c[1])},${f(h.c[2])}) s=(${f(h.s[0])},${f(h.s[1])},${f(h.s[2])})`);
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
