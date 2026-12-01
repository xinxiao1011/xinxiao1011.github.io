// 第 105 轮：列出 bbox 完全落在末端放置台盒内的所有 mesh（= 这个装配体的成员）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm' };
const server = http.createServer((q,s)=>{ let p=decodeURIComponent(q.url.split('?')[0]); if(p==='/')p='/index.html';
  fs.readFile(path.join(ROOT,p),(e,d)=>{ if(e){s.writeHead(404);return s.end('nf');} s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'}); s.end(d); }); });
const wait = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  await new Promise(r=>server.listen(9344,r));
  const b = await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless:'new', protocolTimeout:600000, args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({width:1200,height:900});
  const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto('http://127.0.0.1:9344/index.html?v='+Date.now(),{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin && window.__twin.ready,{timeout:180000});
  await wait(500);

  const r = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    v.root.updateMatrixWorld(true);
    // 台体盒（外扩 2 mm）
    const P = 0.0021*2;
    const X0=-0.941-0.02, X1=-0.077+0.02, Z0=0.653-0.02, Z1=1.082+0.02, Y0=1.640, Y1=2.145;
    const inside = [], straddle = [];
    v.root.traverse(o => {
      if (!o.isMesh) return;
      if (/^BATCH_/.test(o.name)) return;
      const bb = new THREE.Box3().setFromObject(o);
      const full = bb.min.x>X0 && bb.max.x<X1 && bb.min.y>Y0 && bb.max.y<Y1 && bb.min.z>Z0 && bb.max.z<Z1;
      const ov = Math.min(bb.max.x,X1)>Math.max(bb.min.x,X0) && Math.min(bb.max.y,Y1)>Math.max(bb.min.y,Y0) && Math.min(bb.max.z,Z1)>Math.max(bb.min.z,Z0);
      if (!ov) return;
      const rec = { n:o.name||'(无名)', vis:o.visible, mat:(o.material&&o.material.name)||'',
        tris:o.geometry.index?o.geometry.index.count/3:(o.geometry.attributes.position?o.geometry.attributes.position.count/3:0),
        bb:[bb.min.toArray().map(x=>+x.toFixed(3)), bb.max.toArray().map(x=>+x.toFixed(3))],
        cn:o.userData&&o.userData.cn||'', parent:(o.parent&&o.parent.name)||(o.parent&&o.parent.type)||'' };
      (full?inside:straddle).push(rec);
    });
    // 场景里所有「可见」的独立件（非 BATCH）总数
    let visNonBatch = 0; v.root.traverse(o=>{ if(o.isMesh && !/^BATCH_/.test(o.name) && o.visible) visNonBatch++; });
    return { inside, straddle, visNonBatch };
  });
  const sum = a => a.reduce((s,x)=>s+x.tris,0);
  console.log('=== 完全落在台体盒内的件（' + r.inside.length + ' 个 / ' + sum(r.inside) + ' 面）===');
  r.inside.sort((a,b)=>b.tris-a.tris).forEach(x=>console.log(' ', (x.vis?'V':'-'), x.n.padEnd(22), String(x.tris).padStart(7), ' ', x.mat.padEnd(12), x.cn.padEnd(10), x.bb[0].join(',')+' ~ '+x.bb[1].join(',')));
  console.log('\n=== 与台体盒相交但伸出盒外（' + r.straddle.length + ' 个）===');
  r.straddle.sort((a,b)=>b.tris-a.tris).forEach(x=>console.log(' ', (x.vis?'V':'-'), x.n.padEnd(22), String(x.tris).padStart(7), ' ', x.mat.padEnd(12), x.cn.padEnd(10), x.bb[0].join(',')+' ~ '+x.bb[1].join(',')));
  console.log('\n可见独立件总数', r.visNonBatch, ' errs', errs);
  await b.close(); server.close();
})();
