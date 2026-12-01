/* 143l：精测立柱 A 的真实截面（四向射线 + 顶面网格扫描），核准光幕装配基准面 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9778;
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
    const shoot=(ox,oy,oz,dx,dy,dz)=>{
      ray.set(new T.Vector3(ox,oy,oz), new T.Vector3(dx,dy,dz).normalize());
      const h=ray.intersectObject(o3,true);
      if(!h.length) return null;
      return h.slice(0,4).map(q=>({p:[+q.point.x.toFixed(4),+q.point.y.toFixed(4),+q.point.z.toFixed(4)], n:[+q.face.normal.x.toFixed(2),+q.face.normal.y.toFixed(2),+q.face.normal.z.toFixed(2)]}));
    };
    /* 四向，在柱心高度 y=3.15 打 */
    const Y=3.15, ZC=1.331, XC=1.285;
    const fromW=shoot(1.00,Y,ZC, 1,0,0);     // 从台面中心侧往外
    const fromE=shoot(1.55,Y,ZC, -1,0,0);
    const fromS=shoot(XC,Y,1.15, 0,0,1);
    const fromN=shoot(XC,Y,1.52, 0,0,-1);

    /* 顶面网格：1 mm 步长，找最高面 y 与矩形范围 */
    let minX=9,maxX=-9,minZ=9,maxZ=-9,topY=0,n=0;
    for(let x=1.15;x<=1.42;x+=0.002){
      for(let z=1.20;z<=1.46;z+=0.002){
        const h=shoot(x,3.45,z, 0,-1,0);
        if(h&&h[0]&&h[0].p[1]>3.30){ n++; topY=Math.max(topY,h[0].p[1]);
          minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z); }
      }
    }
    /* 光幕当前占位（立柱A） */
    const lc=v.lightCurtains[0];
    const cg=lc.group, wx=cg.position.x, wz=cg.position.z;
    /* 局部 z=-42（竖板外表面）→ 世界 x = wx - (-42)mm ；局部 z=-30（壳体背面）→ wx - (-30)mm */
    const plateFace = wx + 0.042, bodyBack = wx + 0.030, bodyFront = wx - 0.030;
    return { fromW, fromE, fromS, fromN,
      top:{minX:+minX.toFixed(4),maxX:+maxX.toFixed(4),minZ:+minZ.toFixed(4),maxZ:+maxZ.toFixed(4),y:+topY.toFixed(4),n},
      lc:{wx:+wx.toFixed(4), wz:+wz.toFixed(4), plateFace:+plateFace.toFixed(4), bodyBack:+bodyBack.toFixed(4), bodyFront:+bodyFront.toFixed(4)} };
  });

  const fmt=(t,n)=>t?t.map(q=>`${JSON.stringify(q.p)} n=${JSON.stringify(q.n)}`).join('  |  '):'(无命中)';
  console.log('从内向外(+x) :', fmt(res.fromW));
  console.log('从外向内(-x) :', fmt(res.fromE));
  console.log('从 -z 向 +z  :', fmt(res.fromS));
  console.log('从 +z 向 -z  :', fmt(res.fromN));
  console.log('\n顶面矩形：x', res.top.minX, '~', res.top.maxX, ' z', res.top.minZ, '~', res.top.maxZ, ' y=', res.top.y, ' 采样命中', res.top.n);
  console.log('   宽(x)', ((res.top.maxX-res.top.minX)*1000).toFixed(1), 'mm   长(z)', ((res.top.maxZ-res.top.minZ)*1000).toFixed(1), 'mm');
  console.log('   中心 x', ((res.top.minX+res.top.maxX)/2).toFixed(4), ' z', ((res.top.minZ+res.top.maxZ)/2).toFixed(4));
  console.log('\n光幕 A：group.x=', res.lc.wx, ' 竖板外表面 x=', res.lc.plateFace, ' 壳体背面 x=', res.lc.bodyBack, ' 壳体正面 x=', res.lc.bodyFront);
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
