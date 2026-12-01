// 第 105 轮：摸清「末端放置台」在当前场景里的真实归属（节点 / 合批 / 三角面）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm' };
const server = http.createServer((q,s)=>{ let p=decodeURIComponent(q.url.split('?')[0]); if(p==='/')p='/index.html';
  fs.readFile(path.join(ROOT,p),(e,d)=>{ if(e){s.writeHead(404);return s.end('nf');} s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'}); s.end(d); }); });
const wait = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  await new Promise(r=>server.listen(9341,r));
  const b = await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless:'new', protocolTimeout:600000, args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({width:1200,height:900});
  const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto('http://127.0.0.1:9341/index.html?v='+Date.now(),{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin && window.__twin.ready,{timeout:180000});
  await wait(500);

  const r = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    v.root.updateMatrixWorld(true);
    const out = { node: null, batches: [], region: [], partNames: [] };

    // 1) 节点 工作台_工装01
    const n = v.root.getObjectByName('工作台_工装01') || v.scene.getObjectByName('工作台_工装01');
    if (n) {
      const geo = n.geometry;
      const bb = new THREE.Box3().setFromObject(n);
      out.node = { type: n.type, visible: n.visible, isMesh: !!n.isMesh,
        tris: geo ? (geo.index ? geo.index.count/3 : geo.attributes.position.count/3) : 0,
        verts: geo && geo.attributes.position ? geo.attributes.position.count : 0,
        bb: [bb.min.toArray().map(x=>+x.toFixed(4)), bb.max.toArray().map(x=>+x.toFixed(4))],
        childMeshes: (()=>{ const a=[]; n.traverse(o=>{ if(o.isMesh) a.push(o.name); }); return a; })(),
        localPos: n.position.toArray().map(x=>+x.toFixed(4)) };
    }

    // 2) 所有 BATCH
    v.root.traverse(o => {
      if (!o.isMesh) return;
      if (!/^BATCH_/.test(o.name)) return;
      const geo=o.geometry, bb=new THREE.Box3().setFromObject(o);
      out.batches.push({ n:o.name, tris: geo.index?geo.index.count/3:0,
        bb:[bb.min.toArray().map(x=>+x.toFixed(3)), bb.max.toArray().map(x=>+x.toFixed(3))] });
    });

    // 3) 末端放置台区域内的所有 mesh（含 BATCH），按 y 分层看谁占着
    const X0=-0.95, X1=-0.07, Z0=0.645, Z1=1.09, Y0=1.64, Y1=2.14;
    v.root.traverse(o => {
      if (!o.isMesh) return;
      const bb = new THREE.Box3().setFromObject(o);
      const ox = Math.min(bb.max.x,X1)-Math.max(bb.min.x,X0);
      const oy = Math.min(bb.max.y,Y1)-Math.max(bb.min.y,Y0);
      const oz = Math.min(bb.max.z,Z1)-Math.max(bb.min.z,Z0);
      if (ox<=0||oy<=0||oz<=0) return;
      // 只报「主体落在区域里」的（重叠体积占比高）
      const vAll=(bb.max.x-bb.min.x)*(bb.max.y-bb.min.y)*(bb.max.z-bb.min.z);
      const frac = (ox*oy*oz)/vAll;
      if (frac < 0.12) return;
      out.region.push({ n:o.name, batch:/^BATCH_/.test(o.name), frac:+frac.toFixed(3),
        bb:[bb.min.toArray().map(x=>+x.toFixed(3)), bb.max.toArray().map(x=>+x.toFixed(3))] });
    });

    // 4) 部件清单里 x<-0.07 且 z 0.6~1.1 的名字
    if (window.__parts) {
      out.partNames = window.__parts.map(p => p.name).filter(n => /工装0?1$|工装01/.test(n));
    }
    return out;
  });
  console.log('=== NODE 工作台_工装01 ===');
  console.log(JSON.stringify(r.node, null, 1));
  console.log('\n=== BATCH ===');
  r.batches.forEach(x=>console.log(' ', x.n.padEnd(24), String(x.tris).padStart(8), 'tris  ', x.bb[0].join(', '), '~', x.bb[1].join(', ')));
  console.log('\n=== 末端放置台区域内（投影占比>12%）===');
  r.region.forEach(x=>console.log(' ', (x.batch?'[B]':'   '), x.n.padEnd(26), String(x.frac).padStart(6), x.bb[0].join(', '), '~', x.bb[1].join(', ')));
  console.log('\n=== __parts 里的工装01 ===', JSON.stringify(r.partNames));
  console.log('\nerrs', errs);
  await b.close(); server.close();
})();
