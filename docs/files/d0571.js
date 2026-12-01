// 标定：夹爪部件挂到法兰后，安装偏置 z / 旋转方向 与「夹板底面世界高度」的关系
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9255,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:800,height:600});
await pg.goto('http://127.0.0.1:9255/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,300));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(4),L=[];
  const fa=v.flowAction;
  // 跑到夹持前的姿态（用 beltGrip 关键帧姿态）
  fa.setToolMounted(true);
  L.push('toolHeld='+fa.toolHeld+' tool children='+fa.tool.children.length);
  const pad=fa.tool.children.find(c=>c.name==='FLOW_TOOL_JAWN');
  const boxB=()=>new THREE.Box3().setFromObject(pad);
  for (const rot of [Math.PI/2,-Math.PI/2]) {
    for (const z of [0.0,0.02,0.04,0.07,0.10]) {
      fa.tool.position.set(0,0,z);
      fa.tool.rotation.set(rot,0,0);
      v.root.updateMatrixWorld(true);
      const bb=boxB();
      const gp=fa.gripPoint();
      L.push('rot='+(rot>0?'+90':'-90')+'  z='+f(z)+'   夹板 y['+f(bb.min.y)+','+f(bb.max.y)+']  相对指尖中点 dy=['+f(bb.min.y-gp.y)+','+f(bb.max.y-gp.y)+']');
    }
  }
  L.push('gripPoint=('+f(fa.gripPoint().x)+','+f(fa.gripPoint().y)+','+f(fa.gripPoint().z)+')');
  return L.join('\n');
}));
await b.close();server.close();})();
