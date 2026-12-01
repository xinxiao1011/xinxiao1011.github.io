const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{
 await new Promise(r=>server.listen(9294,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:900,height:700});
 pg.on('pageerror',e=>console.log('[pageerror] '+e.message));
 await pg.goto('http://127.0.0.1:9294/index.html?v=1',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
 await new Promise(r=>setTimeout(r,900));
 const out=await pg.evaluate(()=>{
  const v=window.__twin,THREE=window.__THREE,L=[]; v.scene.updateMatrixWorld(true);
  const rc=new THREE.Raycaster();
  const first=(x,z,y0=3.0)=>{rc.set(new THREE.Vector3(x,y0,z),new THREE.Vector3(0,-1,0));
    const h=rc.intersectObject(v.scene,true).filter(o=>o.object.isMesh)[0]; return h?{y:h.point.y,n:h.object.name}:null;};
  L.push('=== 台板前缘外竖直通道（x -0.60~-0.30, z 1.05~1.40）第一面高度mm ===');
  let hdr='        ';
  for(let i=0;i<=15;i++) hdr+=String(Math.round((-0.60+i*0.02)*1000)).padStart(6);
  L.push(hdr);
  for(let j=0;j<=14;j++){const z=1.05+j*0.025; let row='z='+Math.round(z*1000)+' ';
    for(let i=0;i<=15;i++){const x=-0.60+i*0.02; const f=first(x,z);
      row+= (f?String(Math.round(f.y*1000)).padStart(6):'    --');}
    L.push(row);}
  L.push('\n=== (-0.443, 1.13) 逐层 ===');
  rc.set(new THREE.Vector3(-0.443,3.0,1.13),new THREE.Vector3(0,-1,0));
  for(const h of rc.intersectObject(v.scene,true).filter(o=>o.object.isMesh).slice(0,8)) L.push('  y='+h.point.y.toFixed(4)+' '+h.object.name);
  // 工装01 台板精确范围
  const p=v.root.getObjectByName('工作台_工装01'); const bb=new THREE.Box3().setFromObject(p);
  L.push('工装01 bbox '+bb.min.toArray().map(x=>x.toFixed(3))+' ~ '+bb.max.toArray().map(x=>x.toFixed(3)));
  // 台板（厚度段）水平投影：找 y 在 2.09~2.12 的三角面范围
  let x0=9,x1=-9,z0=9,z1=-9,n=0;
  v.scene.traverse(o=>{ if(!o.isMesh||!/^BATCH_/.test(o.name))return; const g=o.geometry,pos=g.attributes.position,idx=g.index;
    if(!idx)return; const M=o.matrixWorld; const a=new THREE.Vector3(),b2=new THREE.Vector3(),c=new THREE.Vector3(),ct=new THREE.Vector3();
    for(let i=0;i<idx.count;i+=3){a.fromBufferAttribute(pos,idx.getX(i));b2.fromBufferAttribute(pos,idx.getX(i+1));c.fromBufferAttribute(pos,idx.getX(i+2));
      ct.copy(a).add(b2).add(c).multiplyScalar(1/3).applyMatrix4(M);
      if(ct.y>2.09&&ct.y<2.125&&ct.x>-1.0&&ct.x<-0.05&&ct.z>0.6&&ct.z<1.15){n++; if(ct.x<x0)x0=ct.x; if(ct.x>x1)x1=ct.x; if(ct.z<z0)z0=ct.z; if(ct.z>z1)z1=ct.z;}}});
  L.push('台板(y2.09~2.125) 三角形 '+n+' 个，范围 x '+x0.toFixed(3)+'~'+x1.toFixed(3)+'  z '+z0.toFixed(3)+'~'+z1.toFixed(3));
  return L.join('\n');
 });
 console.log(out); await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
