// 打印机械臂 rig 各关节世界坐标 + 各件包围盒，检查关节枢轴是否在肩部轴线上
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9186,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:900,height:700});
await pg.goto('http://127.0.0.1:9186/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,700));
const out=await pg.evaluate(async()=>{
  const v=window.__twin; const THREE=await import('/lib/three.module.min.js');
  v.setAnimationPlaying(false); v.setAutoRotate(false);
  // 归零
  for(const n of ['RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6']){const g=v.root.getObjectByName(n);if(g)g.quaternion.identity();}
  v.scene.updateMatrixWorld(true);
  const P=n=>{const g=v.root.getObjectByName(n);if(!g)return null;const p=new THREE.Vector3();g.getWorldPosition(p);return [+p.x.toFixed(3),+p.y.toFixed(3),+p.z.toFixed(3)];};
  const rigs={};for(const n of ['RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6'])rigs[n]=P(n);
  // 各关节的直接子节点
  const kids={};for(const n of ['RIG_J1','RIG_J2','RIG_J3']){const g=v.root.getObjectByName(n);kids[n]=g?g.children.map(c=>c.name+(c.isMesh?'[m]':'[g]')):[];}
  // 底座、回转座、大臂世界包围盒（归零姿态）
  const bbOf=n=>{const g=v.root.getObjectByName(n);if(!g)return null;const bb=new THREE.Box3().setFromObject(g);return {min:[+bb.min.x.toFixed(3),+bb.min.y.toFixed(3),+bb.min.z.toFixed(3)],max:[+bb.max.x.toFixed(3),+bb.max.y.toFixed(3),+bb.max.z.toFixed(3)],size:bb.getSize(new THREE.Vector3()).toArray().map(x=>+x.toFixed(3))};};
  const names=['工作台_工装04','机械臂_大臂02','机械臂_大臂01','机械臂_前臂01','机械臂_前臂02','机械臂_腕部01'];
  const boxes={};for(const n of names)boxes[n]=bbOf(n);
  // 枢轴相对父级、父级缩放
  const info={};for(const n of ['RIG_J1','RIG_J2','RIG_J3']){const g=v.root.getObjectByName(n);if(!g)continue;info[n]={pos:g.position.toArray().map(x=>+x.toFixed(4)),scl:g.scale.toArray().map(x=>+x.toFixed(4)),parent:g.parent&&g.parent.name};}
  return {rigs,kids,boxes,info};
});
console.log('RIG世界坐标');for(const k in out.rigs)console.log(' ',k.padEnd(8),JSON.stringify(out.rigs[k]));
console.log('枢轴局部');for(const k in out.info)console.log(' ',k,JSON.stringify(out.info[k]));
console.log('J1子节点',out.kids['RIG_J1'].join(', '));
console.log('J2子节点',out.kids['RIG_J2'].join(', '));
console.log('包围盒');for(const k in out.boxes)console.log(' ',k.padEnd(14),'min',out.boxes[k].min.join(','),'max',out.boxes[k].max.join(','),'size',out.boxes[k].size.join(','));
await b.close();server.close();})();
