// 检查 HMI 面板局部轴在世界空间的实际方向，判断文字为何倒立
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9189,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9189/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const out=await pg.evaluate(()=>{
  const THREE=window.__THREE;const v=window.__twin;const L=[];const f=n=>(+n).toFixed(3);
  const panel=v.scene.getObjectByName('HMI_PANEL');
  panel.updateWorldMatrix(true,false);
  // 局部轴在世界方向
  const ax=new THREE.Vector3(1,0,0).transformDirection(panel.matrixWorld);
  const ay=new THREE.Vector3(0,1,0).transformDirection(panel.matrixWorld);
  const az=new THREE.Vector3(0,0,1).transformDirection(panel.matrixWorld);
  L.push('局部+X 世界=('+f(ax.x)+','+f(ax.y)+','+f(ax.z)+')');
  L.push('局部+Y 世界=('+f(ay.x)+','+f(ay.y)+','+f(ay.z)+')');
  L.push('局部+Z 世界=('+f(az.x)+','+f(az.y)+','+f(az.z)+')');
  // 屏幕 mesh 的 texture flipY
  const screen=v._hmiScreen;
  L.push('screen texture flipY='+screen.material.map.flipY);
  // 屏幕世界位置
  const sw=new THREE.Vector3();screen.getWorldPosition(sw);
  L.push('screen world=('+f(sw.x)+','+f(sw.y)+','+f(sw.z)+')');
  // 斜面视觉上方 = TL(1.3143,1.8576) - BL(1.0687,2.2245)
  L.push('斜面视觉上方方向=(+x,-y)');
  return L.join('\n');
});
console.log(out);
await b.close();server.close();})();
