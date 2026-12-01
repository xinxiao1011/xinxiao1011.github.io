// 第 106 轮：新台体里「旧吸盘圆柱 / 旧夹爪盒 / 旧固定盘盒」三条判据还剩多少三角，落在哪一段
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9365,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:900,height:700});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9365/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(400);
 const r=await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin; v.scene.updateMatrixWorld(true);
   const t=v.scene.getObjectByName('工作台_工装01');
   if(!t) return {err:'no table'};
   const g=t.geometry, pos=g.attributes.position, idx=g.index, m=t.matrixWorld;
   const a=new THREE.Vector3();
   const AX=-0.4425,AZ=0.871,R=0.070,Y0=1.870,Y1=2.0795;
   const BD={x0:-0.5095,x1:-0.3755,z0:0.7955,z1:0.9445,y0:2.0790,y1:2.1278};
   const GR={x0:-0.272,x1:-0.140,y0:1.7400,y1:2.0745,z0:0.8450,z1:0.9850};
   const inB=(p,B)=>p.x>B.x0&&p.x<B.x1&&p.y>B.y0&&p.y<B.y1&&p.z>B.z0&&p.z<B.z1;
   let cup=0,grip=0,board=0;
   const cupYs={},gripYs={};
   const cupBoxes=[],gripBoxes=[];
   for(let i=0;i<idx.count;i+=3){
     let cx=0,cy=0,cz=0; const pts=[];
     for(let k=0;k<3;k++){ a.fromBufferAttribute(pos,idx.getX(i+k)).applyMatrix4(m); cx+=a.x;cy+=a.y;cz+=a.z; pts.push(a.clone()); }
     cx/=3;cy/=3;cz/=3;
     if(Math.hypot(cx-AX,cz-AZ)<R&&cy>Y0&&cy<Y1){ cup++; const k=(Math.round(cy*1000)/10).toFixed(1); cupYs[k]=(cupYs[k]||0)+1; if(cupBoxes.length<8) cupBoxes.push([+cx.toFixed(3),+cy.toFixed(4),+cz.toFixed(3)]); }
     if(inB(pts[0],GR)&&inB(pts[1],GR)&&inB(pts[2],GR)){ grip++; const k=(Math.round(cy*1000)/10).toFixed(1); gripYs[k]=(gripYs[k]||0)+1; if(gripBoxes.length<8) gripBoxes.push([+cx.toFixed(3),+cy.toFixed(4),+cz.toFixed(3)]); }
     if(inB(pts[0],BD)&&inB(pts[1],BD)&&inB(pts[2],BD)) board++;
   }
   return {cup,grip,board,cupYs,gripYs,cupBoxes,gripBoxes,tris:idx.count/3};
 });
 console.log(JSON.stringify(r,null,1));
 console.log('errs',errs);
 await b.close(); server.close();
})();
