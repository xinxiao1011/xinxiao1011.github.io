const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9473;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:900000,userDataDir:path.join(os.tmpdir(),'wb115c_'+Date.now()),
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
   const geo=mesh.geometry, pos=geo.attributes.position, wm=mesh.matrixWorld;
   const N=pos.count;
   const P=new Float64Array(N*3); const tmp=new TH.Vector3();
   for(let i=0;i<N;i++){ tmp.fromBufferAttribute(pos,i).applyMatrix4(wm);
     P[i*3]=(tmp.x+0.20527)/S; P[i*3+1]=(tmp.y-2.1202)/S; P[i*3+2]=(tmp.z-0.86750)/S; }
   const par=new Int32Array(N); for(let i=0;i<N;i++) par[i]=i;
   const find=a=>{ while(par[a]!==a){ par[a]=par[par[a]]; a=par[a]; } return a; };
   const uni=(a,b)=>{ a=find(a); b=find(b); if(a!==b) par[a]=b; };
   if(geo.index){ const ix=geo.index.array;
     for(let t=0;t<ix.length;t+=3){ uni(ix[t],ix[t+1]); uni(ix[t+1],ix[t+2]); } }
   const groups=new Map();
   for(let i=0;i<N;i++){ const r=find(i); let g=groups.get(r); if(!g){ g={n:0,tri:0,minx:1e9,maxx:-1e9,miny:1e9,maxy:-1e9,minz:1e9,maxz:-1e9}; groups.set(r,g);} 
     g.n++; const x=P[i*3],y=P[i*3+1],z=P[i*3+2];
     if(x<g.minx)g.minx=x; if(x>g.maxx)g.maxx=x; if(y<g.miny)g.miny=y; if(y>g.maxy)g.maxy=y;
     if(z<g.minz)g.minz=z; if(z>g.maxz)g.maxz=z; }
   const arr=[...groups.entries()].sort((a,b)=>b[1].n-a[1].n);
   const PALM=2.0402;
   const jawc=arr.filter(([r,g])=>((2.1202+g.maxy*S)<PALM+0.0006) && Math.abs((g.minz+g.maxz)/2*S)>0.020);
   const lines=arr.filter(([r,g])=>((2.1202+g.maxy*S)<PALM+0.0006)).sort((a,b)=>a[1].miny-b[1].miny).map(([r,g])=>
     'v='+String(g.n).padStart(5)+' x['+g.minx.toFixed(0)+','+g.maxx.toFixed(0)+'] y['+g.miny.toFixed(0)+','+g.maxy.toFixed(0)+'] z['+g.minz.toFixed(0)+','+g.maxz.toFixed(0)+']'+(Math.abs((g.minz+g.maxz)/2*S)>0.020?'  <-JAW':'  body'));
   lines.unshift('MESH matrix identity? '+mesh.matrix.equals(new TH.Matrix4()));
   lines.unshift('jaw comps='+jawc.length+' total comps='+arr.length);
   // y 分段占位：每 10 mm 一层，统计 x/z 范围
   const lay=[];
   for(let y=-140;y<=10;y+=10){
     let mnx=1e9,mxx=-1e9,mnz=1e9,mxz=-1e9,c=0;
     for(let i=0;i<N;i++){ if(Math.abs(P[i*3+1]-y)<5){ c++; const x=P[i*3],z=P[i*3+2];
       if(x<mnx)mnx=x; if(x>mxx)mxx=x; if(z<mnz)mnz=z; if(z>mxz)mxz=z; } }
     lay.push('y'+String(y).padStart(5)+' n='+String(c).padStart(5)+' x['+(c?mnx.toFixed(0):'-')+','+(c?mxx.toFixed(0):'-')+'] z['+(c?mnz.toFixed(0):'-')+','+(c?mxz.toFixed(0):'-')+']');
   }
   return JSON.stringify({verts:N,tris:geo.index?geo.index.count/3:0,comps:arr.length},null,0)+'\n'+lines.join('\n')+'\n--- LAYERS ---\n'+lay.join('\n');
 });
 console.log(JSON.stringify(o,null,1));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
