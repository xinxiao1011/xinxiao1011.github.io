// 新台体在「吸盘位 / 夹爪位」周边的三角密度图（找残边的确切位置）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9366,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:900,height:700});
 await pg.goto('http://127.0.0.1:9366/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(400);
 const r=await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin; v.scene.updateMatrixWorld(true);
   const t=v.scene.getObjectByName('工作台_工装01');
   const g=t.geometry,pos=g.attributes.position,idx=g.index,m=t.matrixWorld;
   const a=new THREE.Vector3();
   const zones={
     grip:{x0:-0.32,x1:-0.08,z0:0.78,z1:1.05,y0:1.68,y1:2.079},
     cup:{x0:-0.62,x1:-0.28,z0:0.70,z1:1.06,y0:1.68,y1:2.079}
   };
   const out={};
   for(const [k,Z] of Object.entries(zones)){
     const CELL=0.004, nx=Math.ceil((Z.x1-Z.x0)/CELL), nz=Math.ceil((Z.z1-Z.z0)/CELL);
     const grid=Array.from({length:nz},()=>new Array(nx).fill(0));
     const ymin={}, ymax={};
     for(let i=0;i<idx.count;i+=3){
       let cx=0,cy=0,cz=0;
       for(let kk=0;kk<3;kk++){ a.fromBufferAttribute(pos,idx.getX(i+kk)).applyMatrix4(m); cx+=a.x;cy+=a.y;cz+=a.z; }
       cx/=3;cy/=3;cz/=3;
       if(cx<Z.x0||cx>Z.x1||cz<Z.z0||cz>Z.z1||cy<Z.y0||cy>Z.y1) continue;
       const i0=Math.floor((cx-Z.x0)/CELL), j0=Math.floor((cz-Z.z0)/CELL);
       if(i0<0||j0<0||i0>=nx||j0>=nz) continue;
       grid[j0][i0]++;
     }
     out[k]={x0:Z.x0,z0:Z.z0,CELL,nx,nz,rows:grid.map(r=>r.join(''))};
   }
   return out;
 });
 for(const [k,z] of Object.entries(r)){
   console.log('=== '+k+'  x0='+z.x0+' z0='+z.z0+' 单元 4mm，数字=三角数(0~9, 9=≥9) ===');
   z.rows.forEach((row,j)=>{
     const chars=row.split('').map(n=> n==='0'?'.':(n>9?'9':n)).join('');
     console.log('z='+(z.z0+j*z.CELL).toFixed(3)+' '+chars);
   });
 }
 await b.close(); server.close();
})();
