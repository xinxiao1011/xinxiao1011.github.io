/* 143c 验收：①四只光幕「抱柱竖板外表面 ↔ 立柱内侧面」贴合间隙（目标 0 mm，不允许负值=嵌入）
              ②四只光幕 ↔ 台面03 立柱本体 是否穿模（沿柱面外打射线，首个命中必须是竖板）
              ③全流程 36000 帧 机械臂 ↔ 光幕 最小间距（AABB 间隙，件体内移后重算） */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9780;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
const FACE={A:1.2371,B:1.2371,C:-1.3908,D:-1.3908};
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
    const o3=v.scene.getObjectByName('工作台_台面03');
    const ray=new T.Raycaster();
    const V=new T.Vector3();

    /* ---- ① 竖板外表面 x：只在「竖板区域」取极值（y 在竖板高度带内、z 在柱面中心 ±30 mm）
             注意不能取整块黑色网格的极值——端盖倒角是 45° 方锥，角点会在别的方向上探出 ---- */
    const place=v.lightCurtains.map(lc=>{
      const m=lc.meshes.find(q=>/端盖与安装座/.test(q.name));
      const g=m.geometry, pos=g.attributes.position, mw=m.matrixWorld;
      let out=null,y0=9,y1=-9,n=0;
      for(let i=0;i<pos.count;i++){
        V.fromBufferAttribute(pos,i).applyMatrix4(mw);
        if(Math.abs(V.z-lc.group.position.z)>0.030) continue;
        if(V.y<3.165||V.y>3.255) continue;
        n++; y0=Math.min(y0,V.y); y1=Math.max(y1,V.y);
        if(out===null) out=V.x; else out = lc.group.position.x>0 ? Math.max(out,V.x) : Math.min(out,V.x);
      }
      return { tag:lc.tag, gx:+lc.group.position.x.toFixed(4), gz:+lc.group.position.z.toFixed(4),
        outer:out===null?null:+out.toFixed(4), yBand:[+y0.toFixed(3),+y1.toFixed(3)], n };
    });

    /* ---- ② 沿柱面外打射线：从「光幕内侧 60 mm」朝柱子打，首个命中应是竖板(≈faceX)，不能再往里空到柱面 ---- */
    const probe=v.lightCurtains.map((lc,i)=>{
      const sx = lc.group.position.x>0 ? -1 : 1;          // 朝柱子的方向
      const startX = lc.group.position.x - sx*0.06;
      const rec=[];
      for(const dy of [-0.10,0,0.06]){
        ray.set(new T.Vector3(startX, 3.05+dy, lc.group.position.z), new T.Vector3(sx,0,0));
        ray.far=0.30;
        const h=ray.intersectObject(lc.group,true);
        rec.push({dy, first: h.length? +h[0].point.x.toFixed(4):null});
      }
      /* 柱面本身 */
      const o3h=(()=>{ ray.set(new T.Vector3(lc.group.position.x, 3.05, lc.group.position.z), new T.Vector3(-sx,0,0)); ray.far=0.4;
        const h=ray.intersectObject(o3,true); return h.length? +h[0].point.x.toFixed(4):null; })();
      return { tag:lc.tag, hits:rec, colFace:o3h };
    });

    /* ---- ③ 全流程机械臂最小 AABB 间隙 ---- */
    const cur=v.lightCurtains.map(lc=>({tag:lc.tag, bb:new T.Box3().setFromObject(lc.group)}));
    const gapAB=(A,B)=>{
      const dx=Math.max(0,A.min.x-B.max.x,B.min.x-A.max.x);
      const dy=Math.max(0,A.min.y-B.max.y,B.min.y-A.max.y);
      const dz=Math.max(0,A.min.z-B.max.z,B.min.z-A.max.z);
      return Math.sqrt(dx*dx+dy*dy+dz*dz);
    };
    const parts=[]; v.root.traverse(o=>{ if(o.isMesh&&/^IRB_/.test(o.name||'')) parts.push(o); });
    a.trigger();
    let f=0,guard=0,best=1e9,bestAt=null; const perStage={};
    while(a.active&&guard<60000){
      a.update(1/60); guard++; f++; v.scene.updateMatrixWorld(true);
      let fm=1e9,fn='';
      for(const m of parts){ const bb=new T.Box3().setFromObject(m);
        for(const c of cur){ const g=gapAB(bb,c.bb); if(g<fm){fm=g;fn=m.name;} } }
      if(fm<best){ best=fm; bestAt={f,st:a.stage+1,name:fn}; }
      const st=a.stage+1, mm=fm*1000;
      if(!perStage[st]||mm<perStage[st].d) perStage[st]={d:+mm.toFixed(1),name:fn,f};
    }
    return { place, probe, frames:f, best:+(best*1000).toFixed(1), bestAt, perStage,
      gxs:v.lightCurtains.map(l=>+l.group.position.x.toFixed(4)) };
  });

  console.log('【① 贴合：竖板外表面 vs 立柱内侧面】');
  res.place.forEach(p=>{
    const face = p.gx>0 ? 1.2371 : -1.3908;
    const gapMM = +((Math.abs(face-p.outer))*1000).toFixed(2);
    const sign = (p.gx>0) ? (p.outer-face) : (face-p.outer);   // >0 表示离柱面还有缝 / <0 表示嵌进柱子
    console.log(`  ${p.tag.padEnd(14)} group.x=${String(p.gx).padStart(9)}  竖板外表面 x=${String(p.outer).padStart(9)}  柱面 x=${face}  间隙=${gapMM} mm  符号=${sign>=0?'外(有缝)':'内(嵌入)'}`);
  });
  console.log('\n【② 沿柱面外射线：首个命中点】');
  res.probe.forEach(p=>console.log(`  ${p.tag.padEnd(14)} 命中=${JSON.stringify(p.hits)}  柱面实测=${p.colFace}`));
  console.log('\n【③ 全流程机械臂 ↔ 光幕 最小 AABB 间隙】');
  console.log(`  总帧 ${res.frames}   最小 ${res.best} mm  ${res.bestAt?res.bestAt.name+' @帧'+res.bestAt.f+' 流程'+res.bestAt.st:'-'}`);
  Object.keys(res.perStage).sort((x,y)=>x-y).forEach(k=>console.log(`    流程${String(k).padStart(2)}  ${String(res.perStage[k].d).padStart(8)} mm  ${res.perStage[k].name}`));
  console.log('\n页面错误：'+(errs.length?errs.join(' | '):'无'));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
