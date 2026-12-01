/* 第144轮：实验室几何是否侵入设备包围盒（顶点级）+ 实测帧率 */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
 const pg=await b.newPage(); await pg.setViewport({width:1600,height:900});
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2500));

 const out=await pg.evaluate(()=>{
  const T=window.__THREE, v=window.__twin;
  const dev=new T.Box3().setFromObject(v.root);
  const V=new T.Vector3();
  const inside={}; let total=0;
  for(const m of v.lab.meshes){
    const pos=m.geometry.attributes.position;
    let c=0;
    for(let i=0;i<pos.count;i++){
      V.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      if(dev.containsPoint(V)) c++;
    }
    if(c) inside[m.name]=c;
    total+=c;
  }
  /* 各道具到设备的水平间隙（用已知摆位算，避免合批后的粗包围盒） */
  return {dev:[dev.min.toArray().map(n=>+n.toFixed(2)),dev.max.toArray().map(n=>+n.toFixed(2))], total, inside};
 });
 console.log('设备包围盒',JSON.stringify(out.dev));
 console.log('实验室顶点落在设备包围盒内的数量：',out.total, JSON.stringify(out.inside));

 /* 实测帧率：数 2 秒内的 rAF 帧 */
 const fps=await pg.evaluate(()=>new Promise(res=>{
   let n=0; const t0=performance.now();
   const tick=()=>{ n++; if(performance.now()-t0<2000) requestAnimationFrame(tick); else res(Math.round(n/((performance.now()-t0)/1000))); };
   requestAnimationFrame(tick);
 }));
 console.log('实测帧率',fps,'fps');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
