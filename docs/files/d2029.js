/* 第144轮：性能 + UI 整体截图 + 干涉自检（实验室不得与设备/流程相交） */
const puppeteer=require('puppeteer-core');
const OUT='tools/qa/_scratch/round144/';
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
 const pg=await b.newPage(); await pg.setViewport({width:1600,height:900});
 const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,3000));
 await pg.screenshot({path:OUT+'u_default.png'});
 await new Promise(r=>setTimeout(r,2500));
 const perf=await pg.evaluate(()=>{
   const v=window.__twin;
   const info=v.renderer.info.render;
   return { calls:info.calls, tris:info.triangles, fps:v.fps||null,
            labMeshes:v.lab.meshes.length };
 });
 /* 干涉自检：实验室静态网格 vs 设备 root（用紧包围盒，逐件） */
 const inter=await pg.evaluate(()=>{
  const T=window.__THREE, v=window.__twin;
  const labBox=new T.Box3().setFromObject(v.lab.group);
  const devBox=new T.Box3().setFromObject(v.root);
  const rootBox=labBox.clone().intersect(devBox);
  const hit=[];
  for(const m of v.lab.meshes){
    const mb=new T.Box3().setFromObject(m);
    v.root.traverse(o=>{ if(!o.isMesh||!o.visible||!o.geometry) return;
      const ob=new T.Box3().setFromObject(o);
      if(!mb.intersectsBox(ob)) return;
      const it=mb.clone().intersect(ob);
      if(it.isEmpty()) return;
      const s=it.getSize(new T.Vector3());
      hit.push({lab:m.name, part:o.name||'(noname)', vol:+(s.x*s.y*s.z).toFixed(5),
        size:[+s.x.toFixed(3),+s.y.toFixed(3),+s.z.toFixed(3)]});
    });
  }
  hit.sort((a,b)=>b.vol-a.vol);
  return {labMin:labBox.min.toArray().map(n=>+n.toFixed(2)), labMax:labBox.max.toArray().map(n=>+n.toFixed(2)),
    devMin:devBox.min.toArray().map(n=>+n.toFixed(2)), devMax:devBox.max.toArray().map(n=>+n.toFixed(2)),
    n:hit.length, top:hit.slice(0,8)};
 });
 console.log('PERF',JSON.stringify(perf));
 console.log('LAB_BOX',JSON.stringify(inter.labMin),JSON.stringify(inter.labMax));
 console.log('DEV_BOX',JSON.stringify(inter.devMin),JSON.stringify(inter.devMax));
 console.log('AABB 相交件数',inter.n);
 inter.top.forEach(h=>console.log('  ',h.lab,'×',h.part,h.vol,JSON.stringify(h.size)));
 console.log('ERR',errs.join(' | ')||'none');
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
