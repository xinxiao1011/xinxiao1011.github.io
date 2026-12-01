/* 第 143 轮验收：① 光幕 ↔ 结构件（立柱/横梁）不穿模 ② 全流程 36000 帧 机械臂 ↔ 光幕 不碰撞 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9773;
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

    /* ---------- 1) 光幕各件 AABB vs 台面03 AABB 干涉 ---------- */
    const o3=v.scene.getObjectByName('工作台_台面03');
    const b3=new T.Box3().setFromObject(o3);
    const boxes=v.lightCurtains.map(lc=>{
      const g=lc.group, bb=new T.Box3().setFromObject(g);
      return { tag:lc.tag, bb, size:bb.getSize(new T.Vector3()), c:bb.getCenter(new T.Vector3()) };
    });

    /* ---------- 2) 机械臂 8 件 × 4 光幕：全流程逐帧最小间距 ---------- */
    const A=new T.Vector3(),B=new T.Vector3(),C=new T.Vector3(),V=new T.Vector3();
    const sample=(mesh,step)=>{
      const g=mesh.geometry,pos=g.attributes.position,idx=g.index;
      const nt=idx?idx.count/3:pos.count/3, seen=new Set(), pts=[];
      for(let t=0;t<nt;t++){
        const i0=idx?idx.getX(t*3):t*3,i1=idx?idx.getX(t*3+1):t*3+1,i2=idx?idx.getX(t*3+2):t*3+2;
        A.fromBufferAttribute(pos,i0);B.fromBufferAttribute(pos,i1);C.fromBufferAttribute(pos,i2);
        for(const p of [A.clone(),B.clone(),C.clone(),A.clone().add(B).add(C).multiplyScalar(1/3)]){
          const k=`${Math.round(p.x/step)},${Math.round(p.y/step)},${Math.round(p.z/step)}`;
          if(seen.has(k))continue; seen.add(k); pts.push(p);
        }
      }
      return pts;
    };
    /* 光幕点云：世界坐标静态 */
    const lcPts=[];
    for(const lc of v.lightCurtains){
      for(const m of lc.group.children){
        const g=m.geometry,pos=g.attributes.position,idx=g.index,mw=m.matrixWorld;
        const nt=idx?idx.count/3:pos.count/3;
        for(let t=0;t<nt;t++){
          for(let k=0;k<3;k++){
            V.fromBufferAttribute(pos, idx?idx.getX(t*3+k):t*3+k).applyMatrix4(mw);
            lcPts.push([V.x,V.y,V.z]);
          }
        }
      }
    }
    const CELL=0.08, grid=new Map();
    for(const p of lcPts){
      const k=`${Math.floor(p[0]/CELL)},${Math.floor(p[1]/CELL)},${Math.floor(p[2]/CELL)}`;
      let arr=grid.get(k); if(!arr){arr=[];grid.set(k,arr);} arr.push(p);
    }
    /* 机械臂各件（局部点云） */
    const parts=[];
    v.root.traverse(o=>{ if(!o.isMesh||!/^IRB_/.test(o.name||''))return; const pts=sample(o,0.05); if(pts.length) parts.push({mesh:o,pts}); });

    const tmp=new T.Vector3();
    const minD=(P)=>{
      let best=9,hit=0,bp=null;
      const mw=P.mesh.matrixWorld;
      for(const lp of P.pts){
        tmp.copy(lp).applyMatrix4(mw);
        const cx=Math.floor(tmp.x/CELL),cy=Math.floor(tmp.y/CELL),cz=Math.floor(tmp.z/CELL);
        for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
          const arr=grid.get(`${cx+dx},${cy+dy},${cz+dz}`); if(!arr)continue;
          for(const p of arr){
            const d2=(p[0]-tmp.x)**2+(p[1]-tmp.y)**2+(p[2]-tmp.z)**2;
            if(d2<best){best=d2;hit++;bp=p;}
          }
        }
      }
      return [Math.sqrt(best), bp];
    };

    a.trigger();
    let f=0,guard=0,pass=0;
    const perStage={}, perPart={};
    while(a.active&&guard<60000){
      a.update(1/60); guard++; f++;
      v.scene.updateMatrixWorld(true);
      const st=a.stage+1;
      for(const P of parts){
        const bb=new T.Box3().setFromObject(P.mesh);
        let near=false;
        for(const q of boxes){ if(q.bb.intersectsBox(bb)){near=true;break;} }
        if(!near) continue;
        pass++;
        const [d,bp]=minD(P);
        if(!isFinite(d)) continue;
        const mm=+(d*1000).toFixed(1);
        if(perPart[P.mesh.name]===undefined||mm<perPart[P.mesh.name]) perPart[P.mesh.name]=mm;
        const cur=perStage[st];
        if(!cur||mm<cur.d) perStage[st]={d:mm,name:P.mesh.name,f,seg:a.seg,cam:bp?bp.map(n=>+n.toFixed(3)):null};
      }
    }
    return {
      frames:f, pass, perStage, perPart,
      lc: boxes.map(q=>({tag:q.tag, size:q.size.toArray().map(n=>+n.toFixed(3)), c:q.c.toArray().map(n=>+n.toFixed(3)), hitT03:q.bb.intersectsBox(b3)})),
      t03:[b3.min.toArray().map(n=>+n.toFixed(3)), b3.max.toArray().map(n=>+n.toFixed(3))],
      n: lcPts.length,
    };
  });

  console.log('总帧', res.frames, ' 光幕点', res.n, ' AABB 粗筛通过', res.pass);
  console.log('\n四只光幕包围盒：');
  res.lc.forEach(q=>console.log(`  ${q.tag.padEnd(14)} 中心=${JSON.stringify(q.c)}  尺寸=${JSON.stringify(q.size)}  与台面03相交=${q.hitT03}`));
  console.log('\n各流程「机械臂 ↔ 光幕」最小间距：');
  Object.keys(res.perStage).sort((p,q)=>p-q).forEach(k=>{const r=res.perStage[k];
    console.log(`  流程${String(k).padStart(2)}  ${String(r.d).padStart(7)} mm  ${r.name}  @帧${r.f} 段${r.seg} 光幕点=${JSON.stringify(r.cam)}`);});
  console.log('\n各件最近值：');
  Object.keys(res.perPart).sort((p,q)=>res.perPart[p]-res.perPart[q]).forEach(k=>console.log(`  ${String(res.perPart[k]).padStart(7)} mm  ${k}`));
  console.log('\n页面错误：'+(errs.length?errs.join(' | '):'无'));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
