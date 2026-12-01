/* 143n：只取「抱柱竖板」区域的顶点，验证其外表面 = 实测柱面（零间隙、零嵌入） */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9781;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
const FACE={A:1.2371,B:1.2371,C:-1.3908,D:-1.3908};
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
    const V=new T.Vector3();
    const keys=['A','B','C','D'];
    return v.lightCurtains.map((lc,i)=>{
      const m=lc.meshes.find(q=>/端盖与安装座/.test(q.name));
      const g=m.geometry,pos=g.attributes.position,mw=m.matrixWorld;
      const gx=lc.group.position.x, gz=lc.group.position.z;
      /* 竖板区域：y 3.17~3.25、沿柱面方向 ±25 mm；取朝柱子那一侧的最大/最小 x */
      let out=null,ymin=9,ymax=-9,n=0;
      for(let k=0;k<pos.count;k++){
        V.fromBufferAttribute(pos,k).applyMatrix4(mw);
        if(Math.abs(V.z-gz)>0.030) continue;
        if(V.y<3.165||V.y>3.255) continue;
        n++;
        ymin=Math.min(ymin,V.y); ymax=Math.max(ymax,V.y);
        if(gx>0) out = out===null?V.x:Math.max(out,V.x); else out = out===null?V.x:Math.min(out,V.x);
      }
      /* 壳体（黄体）背面 x 极值，看是否与竖板内表面相接 */
      const ym=lc.meshes.find(q=>/黄色壳体/.test(q.name));
      let yBack=null;
      const gp=ym.geometry.attributes.position, gmw=ym.matrixWorld;
      for(let k=0;k<gp.count;k++){
        V.fromBufferAttribute(gp,k).applyMatrix4(gmw);
        if(gx>0) yBack = yBack===null?V.x:Math.min(yBack,V.x); else yBack = yBack===null?V.x:Math.max(yBack,V.x);
      }
      return { key:keys[i], tag:lc.tag, gx:+gx.toFixed(4), gz:+gz.toFixed(4),
        plateOuter: out===null?null:+out.toFixed(4), plateY:[+ymin.toFixed(3),+ymax.toFixed(3)], nPts:n,
        bodyBack:+yBack.toFixed(4) };
    });
  });

  console.log('柱面实测：A/B = +1.2371   C/D = −1.3908\n');
  res.forEach(r=>{
    const face = r.gx>0 ? 1.2371 : -1.3908;
    const diff = +( (r.gx>0 ? (r.plateOuter-face) : (face-r.plateOuter))*1000 ).toFixed(2);
    const bodyGap = +((Math.abs(r.bodyBack-r.plateOuter))*1000).toFixed(2);
    console.log(`${r.tag}`);
    console.log(`   竖板外表面 x=${r.plateOuter}  柱面=${face}  差=${diff} mm  ${Math.abs(diff)<0.6?'✔ 贴合':'✘'}`);
    console.log(`   竖板 y 范围=${JSON.stringify(r.plateY)}  参与顶点=${r.nPts}`);
    console.log(`   黄体背面 x=${r.bodyBack}  与竖板内表面间隙=${bodyGap} mm  ${bodyGap<1?'✔ 相接':'✘'}`);
  });
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
