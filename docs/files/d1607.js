const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9131,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9131/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(()=>{
  const v=window.__twin;const lines=[];
  const rigs=['RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6'];
  const chain=n=>{const a=[];let o=v.root.getObjectByName(n);while(o&&o!==v.root){a.unshift(o.name);o=o.parent;}return a.join(' > ');};
  for(const r of rigs){
    const o=v.root.getObjectByName(r); if(!o){lines.push(r+' MISSING');continue;}
    const kids=[]; o.children.forEach(c=>kids.push(c.name+(c.isMesh?'[mesh]':'[grp]')));
    lines.push(r+'  children='+kids.join(', '));
  }
  for(const n of ['工作台_工装04','机械臂_大臂02','机械臂_大臂01','机械臂_前臂02','机械臂_腕部01','补_夹爪_蓝色本体'])
    lines.push('CHAIN '+n+' :: '+chain(n));
  // 统计每个 rig 下的 mesh 数与是否含工装04
  for(const r of rigs){const o=v.root.getObjectByName(r);if(!o)continue;let c=0;o.traverse(k=>{if(k.isMesh)c++;});lines.push('COUNT '+r+' meshes='+c);}
  return lines;
});
console.log(out.join('\n'));
await b.close();server.close();})();
