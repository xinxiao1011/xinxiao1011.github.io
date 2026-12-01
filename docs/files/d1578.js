// 第 106 轮：吸盘位 / 夹爪位 竖射线成分（上往下 + 下往上），确认洞里是什么、有没有残留
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9363,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1100,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9363/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(600);
 const r=await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin; v.scene.updateMatrixWorld(true);
   const rc=new THREE.Raycaster();
   const down=(x,z,y0=4.0)=>{
     rc.set(new THREE.Vector3(x,y0,z), new THREE.Vector3(0,-1,0));
     return rc.intersectObjects(v.scene.children,true).filter(h=>h.object.visible)
       .filter(h=>h.point.y>1.6).slice(0,6)
       .map(h=>h.object.name+'+'+(h.object.userData&&h.object.userData.cn||'')+'@'+h.point.y.toFixed(4));
   };
   const up=(x,z)=>{
     rc.set(new THREE.Vector3(x,1.0,z), new THREE.Vector3(0,1,0));
     return rc.intersectObjects(v.scene.children,true).filter(h=>h.object.visible)
       .slice(0,6).map(h=>h.object.name+'@'+h.point.y.toFixed(4));
   };
   const P={
     cupC:down(-0.4425,0.871), cupRing:[down(-0.4425,0.82),down(-0.4425,0.92),down(-0.50,0.871),down(-0.39,0.871)],
     gripC:down(-0.20,0.92), gripRing:[down(-0.20,0.86),down(-0.20,0.98),down(-0.245,0.92),down(-0.155,0.92)],
     plate:down(-0.70,0.72), plate2:down(-0.10,1.05),
     cupUp:up(-0.4425,0.871), gripUp:up(-0.20,0.92)
   };
   // 洞里还有没有「吸盘/夹爪」残留：统计 cup 圆柱 + grip 盒内所有网格三角
   const AX=-0.4425,AZ=0.871,R=0.075,Y0=1.70,Y1=2.13;
   const GB={x0:-0.29,x1:-0.12,y0:1.70,y1:2.09,z0:0.83,z1:1.00};
   const tally={};
   v.scene.traverse(o=>{
     if(!o.isMesh||!o.visible) return;
     const g=o.geometry,pos=g.attributes.position,idx=g.index; if(!idx) return;
     const m=o.matrixWorld,a=new THREE.Vector3();
     let nc=0,ng=0;
     for(let i=0;i<idx.count;i+=3){
       let cx=0,cy=0,cz=0;
       for(let k=0;k<3;k++){ a.fromBufferAttribute(pos,idx.getX(i+k)).applyMatrix4(m); cx+=a.x; cy+=a.y; cz+=a.z; }
       cx/=3;cy/=3;cz/=3;
       if(Math.hypot(cx-AX,cz-AZ)<R&&cy>Y0&&cy<Y1) nc++;
       if(cx>GB.x0&&cx<GB.x1&&cy>GB.y0&&cy<GB.y1&&cz>GB.z0&&cz<GB.z1) ng++;
     }
     if(nc||ng) tally[o.name]={cup:nc,grip:ng};
   });
   return {P,tally,parts:v.meshes.length};
 });
 console.log('=== 竖射线（上→下）===');
 for(const [k,v] of Object.entries(r.P)) console.log(' ',k.padEnd(9), JSON.stringify(v));
 console.log('\n=== 旧吸盘圆柱 / 旧夹爪盒 内的可见三角（应为空）===');
 console.log(JSON.stringify(r.tally,null,1));
 console.log('parts',r.parts,'errs',errs);
 await b.close(); server.close();
})();
