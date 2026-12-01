const puppeteer=require('puppeteer-core'),path=require('path'),http=require('http'),fs=require('fs');
const ROOT='C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.stl':'model/stl','.wasm':'application/wasm'};
const server=http.createServer((q,s)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';
 fs.readFile(path.join(ROOT,p),(e,d)=>{if(e){s.writeHead(404);return s.end('nf');}
 s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{await new Promise(r=>server.listen(9411,r));
 const b=await puppeteer.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:'new',protocolTimeout:600000,
  args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox','--window-size=1600,1000']});
 const pg=await b.newPage();await pg.setViewport({width:1400,height:900});
 await pg.goto('http://127.0.0.1:9411/index.html?v='+Date.now(),{waitUntil:'load'});
 await pg.waitForFunction(()=>window.__twin&&window.__twin.ready,{timeout:180000});
 await wait(2500);
 const info=await pg.evaluate(()=>{
  const c=document.querySelector('canvas');
  const gl=c.getContext('webgl2')||c.getContext('webgl');
  const dbg=gl&&gl.getExtension('WEBGL_debug_renderer_info');
  return {
   renderer: dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'?',
   vendor: dbg?gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL):'?',
   hudFps:(document.getElementById('hud-fps')||{}).textContent,
   dpr:window.devicePixelRatio, cw:c.width, ch:c.height
  };
 });
 console.log(JSON.stringify(info,null,1));
 await b.close();server.close();})();
