const puppeteer=require('puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const ROOT=process.cwd();const PORT=9680;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
(async()=>{await new Promise(r=>srv.listen(PORT,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:800});
await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
await new Promise(r=>setTimeout(r,3200));
const out=await pg.evaluate(()=>{
  const v=window.__twin,T=window.__THREE,arm=v.unloadArm;
  const G=arm.group; const keep=G.rotation.y; G.rotation.y=0; arm.setCyl(0); arm.setJaw(0);
  G.updateMatrixWorld(true);
  const res=[];
  for(const p of arm.jawParts){
    const m=p.m, g=m.geometry, pos=g.attributes.position, idx=g.index;
    const A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3();
    const tris=[];
    const n = idx? idx.count : pos.count;
    for(let i=0;i<n;i+=3){
      const i0 = idx? idx.getX(i) : i, i1 = idx? idx.getX(i+1) : i+1, i2 = idx? idx.getX(i+2) : i+2;
      A.fromBufferAttribute(pos,i0); B.fromBufferAttribute(pos,i1); C.fromBufferAttribute(pos,i2);
      // 局部 → 世界
      A.copy(A).applyMatrix4(m.matrix); B.copy(B).applyMatrix4(m.matrix); C.copy(C).applyMatrix4(m.matrix);
      A.copy(A).applyMatrix4(new T.Matrix4().multiplyMatrices(G.matrixWorld,new T.Matrix4().identity()));
      B.copy(B).applyMatrix4(new T.Matrix4().multiplyMatrices(G.matrixWorld,new T.Matrix4().identity()));
      C.copy(C).applyMatrix4(new T.Matrix4().multiplyMatrices(G.matrixWorld,new T.Matrix4().identity()));
      tris.push({cy:(A.y+B.y+C.y)/3, zmin:Math.min(A.z,B.z,C.z), zmax:Math.max(A.z,B.z,C.z),
        xmin:Math.min(A.x,B.x,C.x), xmax:Math.max(A.x,B.x,C.x)});
    }
    const bands=[];
    for(let y=2.035;y<2.150;y+=0.005){
      let zmin=1e9,zmax=-1e9,xmin=1e9,xmax=-1e9,k=0;
      for(const t of tris){ if(t.cy>=y&&t.cy<y+0.005){ zmin=Math.min(zmin,t.zmin); zmax=Math.max(zmax,t.zmax); xmin=Math.min(xmin,t.xmin); xmax=Math.max(xmax,t.xmax); k++; } }
      bands.push({y:+y.toFixed(3), n:k, z:k?[+zmin.toFixed(4),+zmax.toFixed(4)]:null, x:k?[+xmin.toFixed(4),+xmax.toFixed(4)]:null});
    }
    res.push({name:m.name, sign:p.sign, bands});
    m.position.z = p.sign*4.15; // 复原
  }
  G.rotation.y=keep; arm.setJaw(4.15); G.updateMatrixWorld(true);
  return res;
});
for(const r of out){
  console.log('\n=== '+r.name+' (sign '+r.sign+') 世界 z 范围 / x 范围（yaw=0，爪闭合 0）');
  for(const bd of r.bands){ if(!bd.n) continue;
    console.log('  y '+bd.y.toFixed(3)+'  n='+String(bd.n).padStart(4)+'  z ['+bd.z[0].toFixed(4)+' , '+bd.z[1].toFixed(4)+']   x ['+bd.x[0].toFixed(4)+' , '+bd.x[1].toFixed(4)+']');
  }
}
await b.close();srv.close();})().catch(e=>{console.error(e);process.exit(1);});
