const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
 const pg=await b.newPage(); await pg.setViewport({width:1000,height:600});
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2000));
 const o=await pg.evaluate(()=>{ const T=window.__THREE, v=window.__twin;
   const rows=[];
   for(const g of Object.values(v.building.groups)){
     for(const m of g.g.children){ if(!m.isMesh) continue;
       const bb=new T.Box3().setFromObject(m);
       rows.push({n:m.name, g:g.g.name, min:bb.min.toArray().map(n=>+n.toFixed(2)), max:bb.max.toArray().map(n=>+n.toFixed(2))});
     }
   }
   return rows.filter(r=>r.max[1]>13.0).sort((a,b)=>b.max[1]-a.max[1]);
 });
 o.forEach(r=>console.log(r.g, r.n, JSON.stringify(r.min), JSON.stringify(r.max)));
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
