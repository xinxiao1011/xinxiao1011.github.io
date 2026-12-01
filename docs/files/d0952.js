const puppeteer = require('puppeteer-core');
const path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm' };
const server = http.createServer((q,s)=>{ let p=decodeURIComponent(q.url.split('?')[0]); if(p==='/')p='/index.html';
  fs.readFile(path.join(ROOT,p),(e,d)=>{ if(e){s.writeHead(404);return s.end('nf');} s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream'}); s.end(d); }); });
(async()=>{
  await new Promise(r=>server.listen(8911,r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: false,
    userDataDir: path.join(ROOT, '_checks', 'prof_' + Date.now()),
    args: ['--window-size=1400,900','--no-sandbox','--no-first-run','--disable-features=Translate']
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1400, height: 860 });
  await pg.goto('http://127.0.0.1:8911/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(()=>window.__twin && window.__twin.ready, { timeout: 120000 });
  const env = await pg.evaluate(()=>{
    const v = window.__twin;
    const gl = v.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      unmasked: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'n/a',
      renderer: gl.getParameter(gl.RENDERER),
      version: gl.getParameter(gl.VERSION),
      dpr: window.devicePixelRatio,
      drawing: [v.renderer.domElement.width, v.renderer.domElement.height],
      calls: v.renderer.info.render.calls,
      tris: v.renderer.info.render.triangles
    };
  });
  console.log('ENV', JSON.stringify(env));
  // 静置测帧
  const idle = await pg.evaluate(()=>new Promise(res=>{ let n=0; const t0=performance.now();
    const tick=()=>{ n++; if(performance.now()-t0<2500) requestAnimationFrame(tick); else res(+(n/((performance.now()-t0)/1000)).toFixed(1)); };
    requestAnimationFrame(tick); }));
  await pg.evaluate(()=>document.getElementById('btn-play').click());
  const play = await pg.evaluate(()=>new Promise(res=>{ let n=0; const t0=performance.now();
    const tick=()=>{ n++; if(performance.now()-t0<2500) requestAnimationFrame(tick); else res(+(n/((performance.now()-t0)/1000)).toFixed(1)); };
    requestAnimationFrame(tick); }));
  console.log('FPS idle=' + idle + ' play=' + play);
  await pg.screenshot({ path: path.join(ROOT,'_checks','headed.png') });
  await b.close(); server.close();
})();
