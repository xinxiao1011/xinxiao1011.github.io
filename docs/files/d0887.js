// 涂色 + 指定机位
// node markcam.js "NAME:R,G,B;NAME2:R,G,B" X Y Z TX TY TZ OUT
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const spec=(process.argv[2]||'').split(';').filter(Boolean).map(s=>{const [n,c]=s.split(':');const v=c.split(',').map(Number);return {n,hex:(Math.round(v[0])<<16)|(Math.round(v[1])<<8)|Math.round(v[2])};});
const pos=[3,4,5].map(i=>+process.argv[i]), tgt=[6,7,8].map(i=>+process.argv[i]);
const OUT=process.argv[9]||'mc';
(async()=>{
await new Promise(r=>server.listen(9177,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9177/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>window.__twin.toggleLabels(false));
await new Promise(r=>setTimeout(r,500));
const res=await pg.evaluate((spec)=>{
  const v=window.__twin, out=[];
  for(const s of spec){
    let cnt=0;
    v.root.traverse(o=>{
      if(o.isMesh&&o.name===s.n){
        o.userData.__o=o.userData.__o||o.material;
        const m=o.material.clone(); m.color=new m.color.constructor(s.hex); m.emissive=new m.color.constructor(s.hex); m.emissiveIntensity=0.35; m.map=null;
        o.material=m; cnt++;
      }
    });
    out.push(s.n+':'+cnt);
  }
  return out;
},spec);
console.log('painted',res.join(' '));
await pg.evaluate((p,t)=>{const v=window.__twin;v.camera.position.set(p[0],p[1],p[2]);v.controls.target.set(t[0],t[1],t[2]);v.controls.update();v.camera.updateMatrixWorld(true);},pos,tgt);
await new Promise(r=>setTimeout(r,600));
const clip=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];});
await pg.screenshot({path:'_checks/'+OUT+'.png',clip:{x:clip[0],y:clip[1],width:clip[2],height:clip[3]}});
console.log('ok',OUT);
await b.close();server.close();
})();
