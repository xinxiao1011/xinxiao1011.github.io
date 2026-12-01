// 给指定零件涂红，出顶视 + 斜视近景＋全景，用于认件
// node mark.js NAME1,NAME2 OUT
const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const NAMES=(process.argv[2]||'').split(',').filter(Boolean);
const TAG=process.argv[3]||'mark';
(async()=>{
await new Promise(r=>server.listen(9170,r));
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage();await pg.setViewport({width:1400,height:1000});
await pg.goto('http://127.0.0.1:9170/index.html?v='+Date.now(),{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
await pg.evaluate(()=>window.__twin.toggleLabels(false));
await new Promise(r=>setTimeout(r,600));
const box=await pg.evaluate((NAMES)=>{
  const v=window.__twin; const hits=[];
  for(const n of NAMES){
    const o=v.root.getObjectByName(n); if(!o) { hits.push({n,miss:true}); continue; }
    o.userData.__markOrig=o.material;
    const m=o.material.clone(); m.color=new m.color.constructor(0xff2b2b); m.emissive=new m.color.constructor(0x551010);
    o.material=m; hits.push({n});
  }
  const last=v.root.getObjectByName(NAMES[NAMES.length-1]);
  const xf=(mm,p)=>{const q=mm.elements;return [q[0]*p[0]+q[4]*p[1]+q[8]*p[2]+q[12],q[1]*p[0]+q[5]*p[1]+q[9]*p[2]+q[13],q[2]*p[0]+q[6]*p[1]+q[10]*p[2]+q[14]];};
  const bb=last.geometry.boundingBox||(last.geometry.computeBoundingBox(),last.geometry.boundingBox);
  const pts=[]; for(let i=0;i<8;i++) pts.push(xf(last.matrixWorld,[(i&1)?bb.max.x:bb.min.x,(i&2)?bb.max.y:bb.min.y,(i&4)?bb.max.z:bb.min.z]));
  const mn=[0,1,2].map(a=>Math.min(...pts.map(p=>p[a]))), mx=[0,1,2].map(a=>Math.max(...pts.map(p=>p[a])));
  return {hits,mn,mx};
},NAMES);
const c=[(box.mn[0]+box.mx[0])/2,(box.mn[1]+box.mx[1])/2,(box.mn[2]+box.mx[2])/2];
const L=Math.max(box.mx[0]-box.mn[0],box.mx[2]-box.mn[2]);
console.log('box',JSON.stringify(box.hits),'c',c.map(v=>v.toFixed(2)).join(','),'L',L.toFixed(2));
const clip=await pg.evaluate(()=>{const r=window.__twin.renderer.domElement.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)];});
const shot=async(name,pos,tgt)=>{await pg.evaluate((p,t)=>{const v=window.__twin;v.camera.position.set(p[0],p[1],p[2]);v.controls.target.set(t[0],t[1],t[2]);v.controls.update();v.camera.updateMatrixWorld(true);},pos,tgt);await new Promise(r=>setTimeout(r,450));await pg.screenshot({path:'_checks/'+name+'.png',clip:{x:clip[0],y:clip[1],width:clip[2],height:clip[3]}});console.log('ok',name);};
await shot(TAG+'_top',[c[0],c[1]+5,c[2]+0.01],[c[0],c[1],c[2]]);
const D=L*1.5+0.5;
await shot(TAG+'_ob',[c[0]-D*0.55,c[1]+D*0.5,c[2]-D*0.7],[c[0],c[1],c[2]]);
await b.close();server.close();
})();
