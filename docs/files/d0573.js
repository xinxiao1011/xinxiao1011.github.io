// 量「腕部 J6 旋转」与「夹爪指轴在世界里的偏航」的关系
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{await new Promise(r=>server.listen(9254,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:800,height:600});
await pg.goto('http://127.0.0.1:9254/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await new Promise(r=>setTimeout(r,300));
console.log(await pg.evaluate(()=>{
  const THREE=window.__THREE,v=window.__twin,f=n=>(+n).toFixed(3),L=[];
  const AX={X:new THREE.Vector3(1,0,0),Y:new THREE.Vector3(0,1,0),Z:new THREE.Vector3(0,0,1)};
  const rigs={};for(let i=1;i<=6;i++)rigs['J'+i]=v.root.getObjectByName('RIG_J'+i);
  const m1=v.root.getObjectByName('补_夹爪_指-1'), p1=v.root.getObjectByName('补_夹爪_指1');
  const pose={j1:0.8901,j2:0.9660,j3:-0.2610,j5:0.8658};
  function apply(j6){
    rigs.J1.quaternion.setFromAxisAngle(AX.Y,pose.j1);
    rigs.J2.quaternion.setFromAxisAngle(AX.X,pose.j2);
    rigs.J3.quaternion.setFromAxisAngle(AX.X,pose.j3);
    rigs.J5.quaternion.setFromAxisAngle(AX.X,pose.j5);
    rigs.J4.quaternion.setFromAxisAngle(AX.Z,0);
    rigs.J6.quaternion.setFromAxisAngle(AX.Z,j6);
    v.root.updateMatrixWorld(true);
    const c1=new THREE.Box3().setFromObject(m1).getCenter(new THREE.Vector3());
    const c2=new THREE.Box3().setFromObject(p1).getCenter(new THREE.Vector3());
    const d=c2.sub(c1);
    return Math.atan2(d.z,d.x);
  }
  L.push('j1=0.8901  指轴角(j6=0)   = '+f(apply(0)));
  L.push('j1=0.8901  指轴角(j6=0.5) = '+f(apply(0.5)));
  L.push('j1=0.8901  指轴角(j6=-0.5)= '+f(apply(-0.5)));
  L.push('j1=0.8901  指轴角(j6=j1)  = '+f(apply(pose.j1)));
  L.push('j1=0.8901  指轴角(j6=-j1) = '+f(apply(-pose.j1)));
  return L.join('\n');
}));
await b.close();server.close();})();
