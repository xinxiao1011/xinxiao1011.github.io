const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs'),os=require('os');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin',PORT=9444;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
(async()=>{let b=null;try{
 await new Promise((r,j)=>{server.on('error',j);server.listen(PORT,r);});
 b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',
  protocolTimeout:600000,userDataDir:path.join(os.tmpdir(),'wb_l_'+Date.now()),
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox']});
 const pg=await b.newPage();await pg.setViewport({width:1000,height:760});
 await pg.goto('http://127.0.0.1:'+PORT+'/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await new Promise(r=>setTimeout(r,900));
 const o=await pg.evaluate(()=>{
   const v=window.__twin;
   const arr=(v.labels||[]).map(l=>({t:l.spec.text,tag:l.spec.tag,bb:[+l.bb.min.y.toFixed(3),+l.bb.max.y.toFixed(3)]}));
   return {n:arr.length, spray:arr.filter(a=>/喷胶/.test(a.t))};
 });
 console.log(JSON.stringify(o,null,1));
}catch(e){console.error('FAIL',e.stack||e);}finally{try{if(b)await b.close();}catch(e){}try{server.close();}catch(e){}}})();
