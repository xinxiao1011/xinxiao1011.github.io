// 查找当前面板左边（-z方向）附近的斜面结构
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9203,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9203/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  // 列出场景中所有名字含"工装"的部件及其包围盒中心（找 HMI 控制台相关）
  const list=[];
  v.root.traverse(o=>{
    if(o.isMesh && o.name && /工装/.test(o.name)){
      const bb=new THREE.Box3().setFromObject(o);
      const c=bb.getCenter(new THREE.Vector3());
      const s=bb.getSize(new THREE.Vector3());
      list.push({name:o.name,c:[c.x,c.y,c.z],s:[s.x,s.y,s.z]});
    }
  });
  // 找 z < -2.4（当前面板左边，z 更负）附近的部件
  L.push('=== z<-2.3 的工装部件（面板左边区域）===');
  for(const it of list){ if(it.c[2] < -2.3) L.push(`${it.name}: center=(${f(it.c[0])},${f(it.c[1])},${f(it.c[2])}) size=(${f(it.s[0])},${f(it.s[1])},${f(it.s[2])})`); }
  L.push('=== 所有工装部件（按z排序）===');
  list.sort((a,b)=>a.c[2]-b.c[2]);
  for(const it of list){ L.push(`${it.name}: center=(${f(it.c[0])},${f(it.c[1])},${f(it.c[2])}) size=(${f(it.s[0])},${f(it.s[1])},${f(it.s[2])})`); }
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
