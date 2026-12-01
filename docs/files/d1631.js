const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9472;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:900000,userDataDir:path.join(os.tmpdir(),'wb115s_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:900,height:700});
 pg.on('pageerror',e=>console.log('[err]',e.message));
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,600));
 const o=await pg.evaluate(()=>{
   const v=window.__twin, TH=window.__THREE, S=2.386016545956327e-3;
   let mesh=null; v.gripSeated.traverse(o=>{ if(o.isMesh&&!mesh) mesh=o; });
   mesh.updateMatrixWorld(true);
   const geo=mesh.geometry, pos=geo.attributes.position;
   // 统一到世界 → 台面相对 mm
   const wm=mesh.matrixWorld;
   const N=pos.count;
   const P=new Float64Array(N*3);
   const tmp=new TH.Vector3();
   for(let i=0;i<N;i++){
     tmp.fromBufferAttribute(pos,i).applyMatrix4(wm);
     P[i*3]=(tmp.x-(-0.20527))/S; P[i*3+1]=(tmp.y-2.1202)/S; P[i*3+2]=(tmp.z-0.86750)/S;
   }
   // 顶点按 0.05 mm 量化做并查集
   const key=i=>Math.round(P[i*3]/0.25)+'_'+Math.round(P[i*3+1]/0.25)+'_'+Math.round(P[i*3+2]/0.25);
   const map=new Map(); const par=new Int32Array(N); for(let i=0;i<N;i++) par[i]=i;
   const find=a=>{ while(par[a]!==a){ par[a]=par[par[a]]; a=par[a]; } return a; };
   const uni=(a,b)=>{ a=find(a); b=find(b); if(a!==b) par[a]=b; };
   for(let i=0;i<N;i++){ const k=key(i); const j=map.get(k); if(j===undefined) map.set(k,i); else uni(i,j); }
   const groups=new Map();
   for(let i=0;i<N;i++){ const r=find(i); let g=groups.get(r); if(!g){ g={n:0,minx:1e9,maxx:-1e9,miny:1e9,maxy:-1e9,minz:1e9,maxz:-1e9}; groups.set(r,g);} 
     g.n++; const x=P[i*3],y=P[i*3+1],z=P[i*3+2];
     if(x<g.minx)g.minx=x; if(x>g.maxx)g.maxx=x; if(y<g.miny)g.miny=y; if(y>g.maxy)g.maxy=y;
     if(z<g.minz)g.minz=z; if(z>g.maxz)g.maxz=z; }
   const arr=[...groups.values()].sort((a,b)=>b.n-a.n);
   const big=arr.filter(g=>g.n>200);
   return {total:N,comps:arr.length,big:big.length,
     list:big.slice(0,14).map(g=>({v:g.n,
       x:[+g.minx.toFixed(0),+g.maxx.toFixed(0)], y:[+g.miny.toFixed(0),+g.maxy.toFixed(0)], z:[+g.minz.toFixed(0),+g.maxz.toFixed(0)],
       dx:+(g.maxx-g.minx).toFixed(0), dy:+(g.maxy-g.miny).toFixed(0), dz:+(g.maxz-g.minz).toFixed(0)}))};
 });
 console.log(JSON.stringify(o,null,1));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
