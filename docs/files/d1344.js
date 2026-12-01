/* 站房剖视按钮点一下，确认真的切换 */
const puppeteer=require('puppeteer-core');
(async()=>{
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--no-sandbox','--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist'],protocolTimeout:600000});
 const pg=await b.newPage(); await pg.setViewport({width:1400,height:800});
 await pg.goto('http://127.0.0.1:8137/index.html',{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:240000});
 await new Promise(r=>setTimeout(r,2200));
 const read=()=>pg.evaluate(()=>{ const g=window.__twin.building.groups;
   return {cut:window.__twin.building.state.cutaway, gzp:g.GZP.g.visible, grf:g.GRF.g.visible,
           btn:document.getElementById('btn-shell').className}; });
 console.log('初始(室内)', JSON.stringify(await read()));
 await pg.click('#btn-shell');
 await new Promise(r=>setTimeout(r,600));
 console.log('点一次(关剖视)', JSON.stringify(await read()));
 await pg.click('#btn-shell');
 await new Promise(r=>setTimeout(r,600));
 console.log('再点一次(开)', JSON.stringify(await read()));
 await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
