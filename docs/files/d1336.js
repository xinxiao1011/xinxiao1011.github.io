/* 143m：四根立柱逐一精测「朝台面中心的内侧面 x」「顶面矩形中心 z」「顶面 y」 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9779;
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
    const ray=new T.Raycaster(); ray.far=2.0;
    const shoot=(o,d)=>{ ray.set(new T.Vector3(...o), new T.Vector3(...d).normalize());
      const h=ray.intersectObject(o3,true); return h.length?h.map(q=>[+q.point.x.toFixed(4),+q.point.y.toFixed(4),+q.point.z.toFixed(4)]):null; };

    /* 四角大致中心（上一轮实测），用于定位窗口 */
    const guess=[['A 右前',1.285,1.331],['B 右后',1.285,-2.559],['C 左前',-1.437,1.333],['D 左后',-1.437,-2.559]];
    const out=[];
    for(const [tag,gx,gz] of guess){
      /* 1) 顶面矩形：2mm 网格俯扫 */
      let minX=9,maxX=-9,minZ=9,maxZ=-9,ty=0;
      for(let x=gx-0.10;x<=gx+0.10;x+=0.002) for(let z=gz-0.10;z<=gz+0.10;z+=0.002){
        const h=shoot([x,3.45,z],[0,-1,0]);
        if(h&&h[0][1]>3.30){ ty=Math.max(ty,h[0][1]);
          minX=Math.min(minX,h[0][0]);maxX=Math.max(maxX,h[0][0]);minZ=Math.min(minZ,h[0][2]);maxZ=Math.max(maxZ,h[0][2]); }
      }
      const cx=(minX+maxX)/2, cz=(minZ+maxZ)/2;
      /* 2) 内侧面：从台面中心往柱子方向打，取第一个命中（x 侧） */
      const inward = gx>0 ? 1 : -1;         // 从中心射向柱子的方向
      const startX = gx - inward*0.25;      // 中心侧起点
      const fh = shoot([startX,ty-0.17,cz],[inward,0,0]);
      const faceX = fh?fh[0][0]:null;
      /* 3) 内侧面 z 范围（沿 z 打两条，确认竖直面覆盖） */
      const zA=shoot([faceX-inward*0.004,ty-0.17,cz-0.10],[0,0,1]);
      const zB=shoot([faceX-inward*0.004,ty-0.17,cz+0.10],[0,0,-1]);
      out.push({tag, cx:+cx.toFixed(4), cz:+cz.toFixed(4), ty:+ty.toFixed(4),
        plateW:+((maxX-minX)*1000).toFixed(1), plateL:+((maxZ-minZ)*1000).toFixed(1),
        faceX: faceX?+(inward>0?faceX:faceX).toFixed(4):null, firstHits: fh?fh.slice(0,3):null,
        zProbe:[zA?zA[0]:null, zB?zB[0]:null]});
    }
    return out;
  });
  res.forEach(r=>{
    console.log(`${r.tag}:  顶面 ${r.plateW}×${r.plateL} mm  y=${r.ty}  中心(${r.cx}, ${r.cz})`);
    console.log(`        内侧面 x=${r.faceX}   前三命中=${JSON.stringify(r.firstHits)}`);
    console.log(`        沿 z 双向命中=${JSON.stringify(r.zProbe)}`);
  });
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
