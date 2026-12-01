/* 143i：确认机械臂各件的命名与提取数量，排除「parts 为空导致 pass=0」的假阴性 */
const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9774;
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
  await new Promise(r=>setTimeout(r,1500));

  const res=await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE;
    v.scene.updateMatrixWorld(true);
    const all=[];
    v.scene.traverse(o=>{ if(o.isMesh){ const bb=new T.Box3().setFromObject(o); const s=bb.getSize(new T.Vector3());
      all.push({name:o.name||'(无名)', parent:(o.parent&&o.parent.name)||'', tris:(o.geometry.index?o.geometry.index.count/3:o.geometry.attributes.position.count/3),
        min:bb.min.toArray().map(n=>+n.toFixed(2)), max:bb.max.toArray().map(n=>+n.toFixed(2)), sz:s.toArray().map(n=>+n.toFixed(2))}); } });
    /* 只挑 y 较高的、可能是机械臂的 */
    const irb=all.filter(o=>/^IRB_/.test(o.name));
    const armish=all.filter(o=>o.max[1]>2.0);
    return { total:all.length, irb:irb, armishCount:armish.length, armish:armish.slice(0,40),
      rootName: v.root && v.root.name, rootChildren:(v.root?v.root.children.map(c=>c.name||'(无名)').slice(0,40):[]) };
  });

  console.log('场景 mesh 总数', res.total);
  console.log('root.name =', res.rootName);
  console.log('root.children =', JSON.stringify(res.rootChildren));
  console.log('\n名字以 IRB_ 开头的 mesh 数 =', res.irb.length);
  res.irb.forEach(o=>console.log(`  ${o.name.padEnd(26)} tris=${String(o.tris).padStart(6)}  min=${JSON.stringify(o.min)} max=${JSON.stringify(o.max)}`));
  console.log('\nmax.y>2.0 的 mesh 数 =', res.armishCount);
  res.armish.forEach(o=>console.log(`  ${o.name.slice(0,30).padEnd(30)} p=${o.parent.slice(0,18).padEnd(18)} min=${JSON.stringify(o.min)} max=${JSON.stringify(o.max)}`));
  console.log('\n页面错误：'+(errs.length?errs.join(' | '):'无'));
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
