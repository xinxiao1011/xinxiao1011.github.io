/* 第145轮验收：站房 vs 实验室/设备 的几何隔离 + 性能 + 显隐 */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
 const pg=await b.newPage(); await pg.setViewport({width:1600,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2500));

 const out=await pg.evaluate(()=>{
  const T=window.__THREE, v=window.__twin;
  const V=new T.Vector3();
  /* 实验室房间内净空（地坪以上、墙内表面之间） */
  const room=new T.Box3(new T.Vector3(-4.15,-0.001,-5.50), new T.Vector3(4.15,5.10,5.50));
  /* 设备实测包围盒 */
  const dev=new T.Box3().setFromObject(v.root);
  let inRoom=0, inDev=0, minD=1e9, worst=null;
  const perMesh={};
  for(const m of v.building.meshes){
    const pos=m.geometry.attributes.position;
    let c=0, c2=0, md=1e9;
    for(let i=0;i<pos.count;i++){
      V.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      if(room.containsPoint(V)) c++;
      if(dev.containsPoint(V)) c2++;
      const d=dev.distanceToPoint(V);
      if(d<md) md=d;
    }
    if(c) perMesh[m.name]='inRoom='+c;
    inRoom+=c; inDev+=c2;
    if(md<minD){ minD=md; worst=m.name; }
  }
  /* 站房外包盒 */
  const bb=new T.Box3().setFromObject(v.building.root);
  return {
    room:[room.min.toArray().map(n=>+n.toFixed(2)),room.max.toArray().map(n=>+n.toFixed(2))],
    dev:[dev.min.toArray().map(n=>+n.toFixed(2)),dev.max.toArray().map(n=>+n.toFixed(2))],
    bld:[bb.min.toArray().map(n=>+n.toFixed(2)),bb.max.toArray().map(n=>+n.toFixed(2))],
    inRoom, inDev, minD:+minD.toFixed(3), worst, perMesh,
    meshes:v.building.meshes.length,
    tris:v.building.meshes.reduce((a,m)=>a+(m.geometry.index?m.geometry.index.count/3:m.geometry.attributes.position.count/3),0),
    calls:v.renderer.info.render.calls,
  };
 });
 for(const k of ['room','dev','bld']) console.log(k.toUpperCase(), JSON.stringify(out[k]));
 console.log('站房顶点落在实验室内净空：', out.inRoom, JSON.stringify(out.perMesh));
 console.log('站房顶点落在设备包围盒内：', out.inDev);
 console.log('站房到设备的最小距离：', out.minD, 'm  (最近件', out.worst, ')');
 console.log('合批网格', out.meshes, '三角面', out.tris, 'draw calls', out.calls);

 const fps=await pg.evaluate(()=>new Promise(res=>{
   let n=0; const t0=performance.now();
   const tick=()=>{ n++; if(performance.now()-t0<2500) requestAnimationFrame(tick); else res(Math.round(n/((performance.now()-t0)/1000))); };
   requestAnimationFrame(tick);
 }));
 console.log('实测帧率', fps, 'fps');
 console.log('ERR', errs.join(' | ')||'none');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
