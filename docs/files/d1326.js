const puppeteer = require('puppeteer-core');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = process.cwd(); const PORT = 9764;
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.json':'application/json','.png':'image/png' };
const srv = http.createServer((q,r)=>{ let u=decodeURIComponent(q.url.split('?')[0]); if(u==='/')u='/index.html';
  fs.readFile(path.join(ROOT,u),(e,d)=>{ if(e){r.writeHead(404);return r.end('nf');} r.writeHead(200,{'Content-Type':MIME[path.extname(u)]||'application/octet-stream','Cache-Control':'no-store'}); r.end(d); }); });
(async()=>{
  await new Promise(r=>srv.listen(PORT,r));
  const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
  const pg=await b.newPage();
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`,{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
  await new Promise(r=>setTimeout(r,1500));
  const out=await pg.evaluate(()=>{
    const v=window.__twin,T=window.__THREE;
    v.scene.updateMatrixWorld(true);
    const o=v.scene.getObjectByName('工作台_台面03');
    const pos=o.geometry.attributes.position, m=o.matrixWorld, V=new T.Vector3();
    const slice=(y0,y1,cell)=>{
      const map=new Map();
      for(let i=0;i<pos.count;i++){
        V.fromBufferAttribute(pos,i).applyMatrix4(m);
        if(V.y<y0||V.y>y1) continue;
        const k=`${Math.round(V.x/cell)},${Math.round(V.z/cell)}`;
        let a=map.get(k); if(!a){a={n:0,x:0,z:0};map.set(k,a);} a.n++; a.x+=V.x; a.z+=V.z;
      }
      return [...map.values()].map(a=>({n:a.n,x:+(a.x/a.n).toFixed(3),z:+(a.z/a.n).toFixed(3)})).sort((p,q)=>q.n-p.n);
    };
    /* 全局：按 5 cm 格看 y 2.55~2.65 这一层有哪些实体 */
    return { mid: slice(2.55,2.65,0.05), low: slice(1.9,2.0,0.05), hi: slice(3.25,3.30,0.05) };
  });
  const dump=(tag,arr)=>{ console.log('--- '+tag+' ---'); arr.slice(0,24).forEach(c=>console.log(`  n=${String(c.n).padStart(4)} x=${c.x} z=${c.z}`)); };
  dump('y2.55~2.65', out.mid); dump('y1.90~2.00', out.low); dump('y3.25~3.30', out.hi);
  await b.close(); srv.close();
})().catch(e=>{console.error(e);process.exit(1);});
