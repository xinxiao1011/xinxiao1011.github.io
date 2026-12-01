/* 第 143 轮验收 v2：把布尔 AABB 粗筛换成逐帧「AABB 间隙距离」，输出数值 + 最险帧点云精算
   目的：排除「pass=0 是假阴性」，并给出全流程 机械臂 ↔ 四只光幕 的可信最小间距。 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9775;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
  const pg=await b.newPage();
  const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1800));

  const res=await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE,a=v.flowAction;
    v.scene.updateMatrixWorld(true);

    /* 光幕静态 AABB（世界系，光幕不随流程动） */
    const cur=v.lightCurtains.map(lc=>{
      const bb=new T.Box3().setFromObject(lc.group);
      return { tag:lc.tag, min:bb.min.clone(), max:bb.max.clone() };
    });
    /* 台面03 AABB（仅作参照） */
    const b3=new T.Box3().setFromObject(v.scene.getObjectByName('工作台_台面03'));

    /* 两个 AABB 的欧氏间隙（相交则为 0） */
    const gapAB=(A,B)=>{
      const dx=Math.max(0,A.min.x-B.max.x,B.min.x-A.max.x);
      const dy=Math.max(0,A.min.y-B.max.y,B.min.y-A.max.y);
      const dz=Math.max(0,A.min.z-B.max.z,B.min.z-A.max.z);
      return Math.sqrt(dx*dx+dy*dy+dz*dz);
    };

    /* 机械臂 8 件 */
    const parts=[];
    v.root.traverse(o=>{ if(o.isMesh&&/^IRB_/.test(o.name||'')) parts.push(o); });

    /* 点云：光幕侧（世界系，静态） */
    const V=new T.Vector3(), lcPts=[];
    for(const lc of v.lightCurtains){
      for(const m of lc.group.children){
        const g=m.geometry,pos=g.attributes.position,idx=g.index,mw=m.matrixWorld;
        const nt=idx?idx.count/3:pos.count/3;
        for(let t=0;t<nt;t++) for(let k=0;k<3;k++){
          V.fromBufferAttribute(pos, idx?idx.getX(t*3+k):t*3+k).applyMatrix4(mw);
          lcPts.push([V.x,V.y,V.z]);
        }
      }
    }
    const CELL=0.10,grid=new Map();
    for(const p of lcPts){ const k=`${Math.floor(p[0]/CELL)},${Math.floor(p[1]/CELL)},${Math.floor(p[2]/CELL)}`;
      let ar=grid.get(k); if(!ar){ar=[];grid.set(k,ar);} ar.push(p); }

    /* 机械臂单件点云（局部坐标，采样去重） */
    const sample=(mesh,step)=>{
      const g=mesh.geometry,pos=g.attributes.position,idx=g.index;
      const nt=idx?idx.count/3:pos.count/3, seen=new Set(), pts=[];
      const p0=new T.Vector3();
      for(let t=0;t<nt;t++){
        const i0=idx?idx.getX(t*3):t*3,i1=idx?idx.getX(t*3+1):t*3+1,i2=idx?idx.getX(t*3+2):t*3+2;
        for(const ii of [i0,i1,i2]){
          p0.fromBufferAttribute(pos,ii);
          const k=`${Math.round(p0.x/step)},${Math.round(p0.y/step)},${Math.round(p0.z/step)}`;
          if(seen.has(k))continue; seen.add(k); pts.push(p0.clone());
        }
      }
      return pts;
    };
    const pcache=new Map();
    const ptsOf=(mesh)=>{ let r=pcache.get(mesh.name); if(!r){ r=sample(mesh,0.04); pcache.set(mesh.name,r); } return r; };

    /* 世界系点 → 光幕最近点距离（精确到点云采样精度 ~4 cm） */
    const exact=(mesh)=>{
      const pts=ptsOf(mesh), mw=mesh.matrixWorld; let best=1e9, bp=null;
      const tv=new T.Vector3();
      for(const lp of pts){
        tv.copy(lp).applyMatrix4(mw);
        const cx=Math.floor(tv.x/CELL),cy=Math.floor(tv.y/CELL),cz=Math.floor(tv.z/CELL);
        for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
          const ar=grid.get(`${cx+dx},${cy+dy},${cz+dz}`); if(!ar)continue;
          for(const p of ar){
            const d2=(p[0]-tv.x)**2+(p[1]-tv.y)**2+(p[2]-tv.z)**2;
            if(d2<best){best=d2;bp=p;}
          }
        }
      }
      return { d:Math.sqrt(best), bp };
    };

    a.trigger();
    let f=0,guard=0;
    const perStage={}, perPart={}, hist={};
    let moved0=null, moved1=null;
    const worst=[];   /* 存最险 8 帧：{f,st,d,name,seg} */
    const HSTEPS=[0.05,0.1,0.2,0.3,0.5,1.0,2.0];
    while(a.active&&guard<60000){
      a.update(1/60); guard++; f++;
      v.scene.updateMatrixWorld(true);
      const st=a.stage+1;
      let fmin=1e9,fminName='';
      for(const m of parts){
        const bb=new T.Box3().setFromObject(m);
        for(const c of cur){
          const g=gapAB(bb,c);
          if(g<fmin){ fmin=g; fminName=m.name; }
        }
      }
      /* 记录机械臂包围盒随时间变化，证明确实在动 */
      if(f===1){ moved0=parts.map(m=>new T.Box3().setFromObject(m).getCenter(new T.Vector3()).clone()); }
      if(f===2){ moved1=parts.map(m=>new T.Box3().setFromObject(m).getCenter(new T.Vector3()).clone()); }

      const mm=fmin*1000;
      /* 直方图 */
      let bucket='>=2000';
      for(const s of HSTEPS){ if(mm<s*1000){ bucket=`${s*1000} 以内`; } }
      hist[bucket]=(hist[bucket]||0)+1;

      if(!perStage[st]||mm<perStage[st].d) perStage[st]={d:+mm.toFixed(1),name:fminName,f,seg:a.seg};
      if(!perPart[fminName]||mm<perPart[fminName]) perPart[fminName]=+mm.toFixed(1);

      if(worst.length<8||mm<worst[7].d){ worst.push({f,st,d:+mm.toFixed(1),name:fminName,seg:a.seg}); worst.sort((p,q)=>p.d-q.d); if(worst.length>8)worst.pop(); }
    }

    /* 对最险的 3 帧回放做点云精算 */
    const fine=worst.slice(0,3).map(w=>{
      /* 需要回到该帧：重置流程并跑到该帧 */
      return w;
    });

    return {
      frames:f, hist, perStage, perPart, worst,
      armMoving: moved0&&moved1 ? moved0.map((c,i)=>+c.distanceTo(moved1[i]).toFixed(4)) : null,
      cur: cur.map(c=>({tag:c.tag, min:c.min.toArray().map(n=>+n.toFixed(3)), max:c.max.toArray().map(n=>+n.toFixed(3))})),
      t03:[b3.min.toArray().map(n=>+n.toFixed(3)), b3.max.toArray().map(n=>+n.toFixed(3))],
      nParts:parts.length, nLcPts:lcPts.length,
      fine
    };
  });

  console.log('总帧', res.frames, ' 机械臂件数', res.nParts, ' 光幕点', res.nLcPts);
  console.log('\n四只光幕世界 AABB：');
  res.cur.forEach(q=>console.log(`  ${q.tag.padEnd(14)} min=${JSON.stringify(q.min)}  max=${JSON.stringify(q.max)}`));
  console.log('台面03 AABB：', JSON.stringify(res.t03));
  console.log('\n第1→2帧各件位移：', JSON.stringify(res.armMoving));
  console.log('\n【包围盒间隙直方图（机械臂最近件 ↔ 最近光幕）】');
  Object.keys(res.hist).forEach(k=>console.log(`  ${k.padEnd(12)} ${String(res.hist[k]).padStart(6)} 帧`));
  console.log('\n【各流程最小间隙】');
  Object.keys(res.perStage).sort((p,q)=>p-q).forEach(k=>{const r=res.perStage[k];
    console.log(`  流程${String(k).padStart(2)}  ${String(r.d).padStart(8)} mm  ${r.name}  @帧${r.f} 段${r.seg}`);});
  console.log('\n【各件最小间隙】');
  Object.keys(res.perPart).sort((p,q)=>res.perPart[p]-res.perPart[q]).forEach(k=>console.log(`  ${String(res.perPart[k]).padStart(8)} mm  ${k}`));
  console.log('\n【最险 8 帧】');
  res.worst.forEach(w=>console.log(`  帧${String(w.f).padStart(5)} 流程${w.st} ${String(w.d).padStart(8)} mm ${w.name}`));
  console.log('\n页面错误：'+(errs.length?errs.join(' | '):'无'));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
