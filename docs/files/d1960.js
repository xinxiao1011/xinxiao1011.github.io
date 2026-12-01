// 第 105 轮：末端放置台 STL 单件多视角出图
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm','.stl':'application/octet-stream' };
const server = http.createServer((q,s)=>{ let p=decodeURIComponent(q.url.split('?')[0]); if(p==='/')p='/index.html';
  fs.readFile(path.join(ROOT,p),(e,d)=>{ if(e){s.writeHead(404);return s.end('nf');} s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'}); s.end(d); }); });
const wait = ms => new Promise(r=>setTimeout(r,ms));
const OUT = path.join(ROOT,'_checks');
(async () => {
  await new Promise(r=>server.listen(9343,r));
  const b = await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless:'new', protocolTimeout:600000, args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({width:1100,height:900});
  pg.on('pageerror',e=>console.log('[err]',e.message));
  await pg.goto('http://127.0.0.1:9343/tools/qa/_stlone.html?src=models/plate_src.stl&v='+Date.now(),{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__done,{timeout:180000});
  console.log('info', JSON.stringify(await pg.evaluate(()=>window.__info)));

  const shots = [
    ['iso',   [1.0, 0.62, 1.0], 1.18, [0,0,0], null],
    ['iso2',  [-0.9, 0.75, 0.9], 1.18, [0,0,0], null],
    ['top',   [0.02, 1, 0.02], 1.10, [0,0,0], null],
    ['front', [0, 0.18, 1], 1.18, [0,0,0], null],
    ['side',  [1, 0.18, 0.02], 1.18, [0,0,0], null],
    ['bot',   [0.05, -1, 0.35], 1.18, [0,0,0], null],
    // 固定盘一带放大（居中坐标：X 180.8~237.4→-0.33~56.3 / Z 505.5~567.9→-30.1~32.3 / Y 179.8~200→79.8~100）
    ['plateTop', [0.02, 1, 0.02], 1.0, [-0.3, 90, 1], 46],
    ['plateIso', [0.85, 0.7, 0.75], 1.0, [-0.3, 92, 1], 46],
    ['plateBot', [0.2, -1, 0.5], 1.0, [-0.3, 90, 1], 46],
  ];
  for (const [nm, dir, pad, tgt, half] of shots) {
    await pg.evaluate((d,p,t,h)=>window.__look(d,p,t,h), dir, pad, tgt, half);
    await wait(180);
    await pg.screenshot({ path: path.join(OUT, '_tbl105_' + nm + '.png') });
    console.log('shot', nm);
  }
  await b.close(); server.close();
})();
