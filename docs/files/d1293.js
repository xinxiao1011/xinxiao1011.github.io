const puppeteer=require('puppeteer-core');const http=require('http');const fs=require('fs');const path=require('path');
const ROOT=process.cwd();const PORT=9681;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const srv=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/index.html';fs.readFile(path.join(ROOT,u),(e,d)=>{if(e){r.writeHead(404);return r.end('nf');}r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'});r.end(d);});});
(async()=>{await new Promise(r=>srv.listen(PORT,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11']});
const pg=await b.newPage();await pg.setViewport({width:1200,height:800});
await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
await new Promise(r=>setTimeout(r,3200));
const out=await pg.evaluate(()=>{
  const v=window.__twin,T=window.__THREE,fa=v.flowAction;
  // 把盒子摆到流程九夹取位，且带上盒盖
  const box=fa.box, lid=fa.lid;
  box.position.set(0.916,2.0673,1.5135); box.rotation.set(0,0,0);
  if(lid){ lid.position.set(0.916,2.0673+ (2.1632-2.0558), 1.5135); lid.rotation.set(0,0,0); }
  box.updateMatrixWorld(true); if(lid) lid.updateMatrixWorld(true);
  const cands=[]; box.traverse(o=>{if(o.isMesh)cands.push(o);});
  if(lid) lid.traverse(o=>{if(o.isMesh)cands.push(o);});
  const bb=new T.Box3().setFromObject(box);
  const ctr=bb.getCenter(new T.Vector3());
  const ray=new T.Raycaster(); ray.far=0.5;
  const rows=[];
  for(let y=bb.min.y+0.002;y<bb.max.y+0.02;y+=0.005){
    const widths=[];
    for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){
      const o=new T.Vector3(ctr.x-d[0]*0.3, y, ctr.z-d[1]*0.3);
      ray.set(o,new T.Vector3(d[0],0,d[1]).normalize());
      const hs=ray.intersectObjects(cands,false);
      widths.push(hs.length? +(300-hs[0].distance*1000).toFixed(1) : null);
    }
    const wx=(widths[0]!=null&&widths[1]!=null)?+(widths[0]+widths[1]).toFixed(1):null;
    const wz=(widths[2]!=null&&widths[3]!=null)?+(widths[2]+widths[3]).toFixed(1):null;
    rows.push({rel:+(y-bb.min.y).toFixed(3), wx, wz});
  }
  return {box:[+bb.min.y.toFixed(4),+bb.max.y.toFixed(4)], rows};
});
console.log('盒底/盒顶', out.box);
let last=null;
for(const r of out.rows){
  const w=r.wx;
  if(w!==last){ console.log('  rel '+r.rel.toFixed(3)+'  宽 '+(w==null?'—':w)); last=w; }
}
console.log('（只打印宽度变化处，单位 mm；rel = 距盒底高度）');
await b.close();srv.close();})().catch(e=>{console.error(e);process.exit(1);});
