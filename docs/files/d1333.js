/* 143j：拆解单只光幕各子网格 AABB，找高度 412 mm 的成因（电缆下垂 or 多余几何） */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9776;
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
    const lc=v.lightCurtains[0];
    const out=[];
    lc.group.children.forEach((m,i)=>{
      const bb=new T.Box3().setFromObject(m);
      out.push({i, name:m.name||'(无名)', mat:(m.material&&m.material.name)||'',
        min:bb.min.toArray().map(n=>+n.toFixed(3)), max:bb.max.toArray().map(n=>+n.toFixed(3)),
        sz:bb.getSize(new T.Vector3()).toArray().map(n=>+n.toFixed(3)),
        tris:(m.geometry.index?m.geometry.index.count/3:m.geometry.attributes.position.count/3)});
    });
    const gb=new T.Box3().setFromObject(lc.group);
    /* 全部光幕里最低点 y 与最高点 y */
    const lows=v.lightCurtains.map(c=>+new T.Box3().setFromObject(c.group).min.y.toFixed(3));
    const highs=v.lightCurtains.map(c=>+new T.Box3().setFromObject(c.group).max.y.toFixed(3));
    return { sub:out, group:{min:gb.min.toArray().map(n=>+n.toFixed(3)),max:gb.max.toArray().map(n=>+n.toFixed(3))}, lows, highs };
  });
  console.log('group AABB', JSON.stringify(res.group));
  console.log('四只最低 y', JSON.stringify(res.lows), ' 最高 y', JSON.stringify(res.highs));
  console.log('\n子网格：');
  res.sub.forEach(s=>console.log(`  #${s.i} ${s.name.slice(0,22).padEnd(22)} mat=${(s.mat||'-').slice(0,10).padEnd(10)} tris=${String(s.tris).padStart(5)}  min=${JSON.stringify(s.min)}  max=${JSON.stringify(s.max)}  sz=${JSON.stringify(s.sz)}`));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
