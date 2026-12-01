const puppeteer=require('puppeteer-core'),http=require('http'),path=require('path'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 await new Promise(r=>server.listen(9237,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage(); await pg.setViewport({width:1200,height:800});
 pg.on('pageerror',e=>console.log('[pageerror] '+e.message+'\n'+(e.stack||'').split('\n').slice(0,6).join('\n')));
 pg.on('console',m=>{const t=m.text(); if(/error|缺失|Twin/i.test(t)) console.log('[console] '+t.slice(0,200));});
 await pg.goto('http://127.0.0.1:9237/index.html?v='+Date.now(),{waitUntil:'load'});
 await wait(9000);
 const st=await pg.evaluate(()=>{
  const v=window.__twin; if(!v||!v.ready) return {ready:false};
  const fa=v.flowAction, T=window.__THREE;
  const bb=o=>{const b=new T.Box3().setFromObject(o);return [+b.min.y.toFixed(4),+b.max.y.toFixed(4)];};
  return {ready:true, stageCount:fa.state().stageCount, total:fa.state().total, dur:+fa.state().duration.toFixed(2),
    heatSink: !!v.heatSink, heatBB: v.heatSink?bb(v.heatSink):null,
    jet: !!fa.jet};
 });
 console.log('状态: '+JSON.stringify(st));
 await b.close(); server.close();
})().catch(e=>{console.error(e);process.exit(1);});
