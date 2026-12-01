/* 143k：量立柱 A 上方圈梁/横梁的底面高度，判断抱柱竖板（顶 3.247）是否顶进梁里 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9777;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:900000});
  const pg=await b.newPage();
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1500));

  const res=await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE;
    v.scene.updateMatrixWorld(true);
    const o3=v.scene.getObjectByName('工作台_台面03');

    /* 把所有 台面03 顶点搬到世界系，只留立柱 A 附近柱面区域 */
    const V=new T.Vector3(), pts=[];
    o3.traverse(m=>{
      if(!m.isMesh) return;
      const g=m.geometry, pos=g.attributes.position, mw=m.matrixWorld;
      for(let i=0;i<pos.count;i++){
        V.fromBufferAttribute(pos,i).applyMatrix4(mw);
        if(V.x>1.05&&V.x<1.45&&V.z>1.15&&V.z<1.55&&V.y>3.05) pts.push([V.x,V.y,V.z]);
      }
    });
    /* 按 y 分桶（5 mm），看该柱区上方到底有哪些面 */
    const buckets={};
    for(const p of pts){ const k=(Math.floor(p[1]/0.005)*5); buckets[k]=(buckets[k]||0)+1; }
    /* 抱柱竖板占位：x 1.216..1.354? 竖板在柱面上，位于 x = 1.216 外侧？取 x∈[1.19,1.24] 那条带 */
    const near=[];
    for(const p of pts){ if(p[0]>1.20&&p[0]<1.235) near.push(p); }
    const nb={}; for(const p of near){ const k=(Math.floor(p[1]/0.005)*5); nb[k]=(nb[k]||0)+1; }
    /* 直接从竖板顶部那几个点朝 +x 打射线，看是否被梁拦住（有交点即说明梁更低、竖板插进梁里） */
    const ray=new T.Raycaster();
    const probes=[];
    for(const y of [3.16,3.20,3.24,3.247,3.26,3.30]){
      ray.set(new T.Vector3(1.10,y,1.331), new T.Vector3(1,0,0));
      ray.far=0.35;
      const hit=ray.intersectObject(o3,true);
      probes.push({y, hit:hit.length? +hit[0].point.x.toFixed(4):null, n:hit.length});
    }
    return { n:pts.length, buckets, nearN:near.length, nb, probes };
  });

  console.log('立柱A 上方顶点数', res.n);
  console.log('y 分布(mm→点数)：');
  Object.keys(res.buckets).sort((a,b)=>a-b).forEach(k=>console.log(`  y=${k}  ${res.buckets[k]}`));
  console.log('\n柱面窄带 x∈(1.20,1.235) 顶点数', res.nearN, '：');
  Object.keys(res.nb).sort((a,b)=>a-b).forEach(k=>console.log(`  y=${k}  ${res.nb[k]}`));
  console.log('\n从 x=1.10 向 +x 打射线（找柱面/梁的 x）：');
  res.probes.forEach(p=>console.log(`  y=${p.y}  命中x=${p.hit}  次数=${p.n}`));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
