// 默认视角：某标签的圆点/包围盒/气泡位置 + 裁剪图
// node lbverify.js 标签关键字 TAG
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const KEY=process.argv[2],TAG=process.argv[3]||'lbv';
(async()=>{
await new Promise(r=>server.listen(9108,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9108/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>{window.__twin.setAutoRotate(false);});
await new Promise(r=>setTimeout(r,1800));
const out=await pg.evaluate((KEY)=>{
  const t=window.__twin,L=t.labels.find(x=>x.spec.text.includes(KEY));
  if(!L) return {err:'no label '+KEY};
  const el=t.renderer.domElement,cr=el.getBoundingClientRect(),W=el.clientWidth,H=el.clientHeight;
  const r=L.dot.getBoundingClientRect();
  const dot=[Math.round(r.left+r.width/2-cr.left),Math.round(r.top+r.height/2-cr.top)];
  const me=L.mesh.matrixWorld.elements,bb=L.bb,pts=[];
  for(const X of [bb.min.x,bb.max.x])for(const Y of [bb.min.y,bb.max.y])for(const Z of [bb.min.z,bb.max.z]){
    const v=new t.camera.position.constructor(me[0]*X+me[4]*Y+me[8]*Z+me[12],me[1]*X+me[5]*Y+me[9]*Z+me[13],me[2]*X+me[6]*Y+me[10]*Z+me[14]);
    v.project(t.camera);pts.push([(v.x*.5+.5)*W,(-v.y*.5+.5)*H]);
  }
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const eb=L.el.getBoundingClientRect();
  return {txt:L.spec.text,node:L.spec.node,dot,
    bbox:[Math.round(Math.min(...xs)),Math.round(Math.min(...ys)),Math.round(Math.max(...xs)),Math.round(Math.max(...ys))],
    lab:[Math.round(eb.left-cr.left),Math.round(eb.top-cr.top),Math.round(eb.width),Math.round(eb.height)],W,H,n:t.labels.length,
    cam:t.camera.position.toArray().map(v=>+v.toFixed(2))};
},KEY);
console.log(JSON.stringify(out));
if(!out.err){
  const rc=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top)];});
  const w=Math.min(out.W,420),h=Math.min(out.H,340);
  const cx=out.bbox[0]+(out.bbox[2]-out.bbox[0])/2, cy=out.bbox[1]+(out.bbox[3]-out.bbox[1])/2;
  const x=Math.max(0,Math.min(out.W-w,cx-w/2)), y=Math.max(0,Math.min(out.H-h,cy-h/2));
  await pg.screenshot({path:`_checks/${TAG}.png`,clip:{x:x+rc[0],y:y+rc[1],width:w,height:h}});
  console.log('crop',x,y);
}
await b.close();server.close();
})();
