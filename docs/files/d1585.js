const puppeteer=require('puppeteer-core');
(async()=>{
const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:900000,args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
const pg=await b.newPage(); await pg.setViewport({width:1440,height:900});
const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:120000});
const info=await pg.evaluate(()=>{
  const v=window.__twin, fa=v.flowAction;
  return { ready:!!v.ready, stage:fa.stage, seg:fa.seg, active:fa.active,
           totalDur:+fa.totalDur.toFixed(2), stages:fa.stages? fa.stages.length : null,
           durList:(fa.stageDur||[]).map(n=>+n.toFixed(2)) };
});
console.log(JSON.stringify(info,null,1));
console.log('pageerrors:', errs.length? errs.join(' | '):'none');
await b.close();
})();
