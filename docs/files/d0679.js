// 第 106 轮：吸盘位 / 夹爪位 竖射线网格（确认没有通孔、表面高度一致）
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9368,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
   args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:900,height:700});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:9368/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(500);
 const r=await pg.evaluate(()=>{
   const THREE=window.__THREE,v=window.__twin; v.scene.updateMatrixWorld(true);
   const t=v.scene.getObjectByName('工作台_工装01');
   const rc=new THREE.Raycaster();
   const top=(x,z)=>{ rc.set(new THREE.Vector3(x,3.2,z),new THREE.Vector3(0,-1,0));
     const hits=rc.intersectObject(t,true).filter(h=>h.point.y>2.0);
     return hits.length? hits[0].point.y : null; };
   const out={holes:[],minY:9,maxY:-9,n:0};
   const cells=[];
   for(let z=0.820;z<=0.950;z+=0.002){
     let row='';
     for(let x=-0.575;x<=-0.310;x+=0.002){
       const y=top(x,z); out.n++;
       if(y===null){ row+='.'; out.holes.push([+x.toFixed(3),+z.toFixed(3)]); }
       else { if(y<out.minY)out.minY=y; if(y>out.maxY)out.maxY=y;
         row += y>2.1245?'A':(y>2.1190?'B':(y>2.1000?'C':'D')); }
     }
     cells.push(row);
   }
   out.rows=cells;
   // 夹爪位（吸附面以上）
   const gz=[];
   for(let z=0.800;z<=1.030;z+=0.004){
     let row='';
     for(let x=-0.290;x<=-0.110;x+=0.004){
       const y=top(x,z);
       row += (y===null)?'.':(y>2.1245?'A':(y>2.1190?'B':(y>2.1000?'C':(y>2.0800?'E':'D'))));
     }
     gz.push('z='+z.toFixed(3)+' '+row);
   }
   out.gripRows=gz;
   return out;
 });
 console.log('采样点',r.n,' 未命中(通孔)',r.holes.length);
 console.log('命中高度范围', r.minY&&r.minY.toFixed(4), '~', r.maxY&&r.maxY.toFixed(4));
 if(r.holes.length) console.log('通孔采样', JSON.stringify(r.holes.slice(0,20)));
 console.log('\n=== 吸盘位俯视（2mm 网格，x −0.575→−0.310 / z 0.820→0.950）A>2.1245 B>2.1190 C>2.1000 D 更低 . 通孔 ===');
 r.rows.forEach((row,j)=>console.log('z='+(0.820+j*0.002).toFixed(3)+' '+row));
 console.log('\n=== 夹爪位俯视（4mm 网格，x −0.290→−0.110 / z 0.800→1.030）E 2.0800~2.1000 ===');
 r.gripRows.forEach(s=>console.log(s));
 console.log('errs',errs);
 await b.close(); server.close();
})();
