// 第 105 轮：遍历 scene 找全部 BATCH，并统计末端放置台区域内的三角面归属
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.glb':'model/gltf-binary','.wasm':'application/wasm' };
const server = http.createServer((q,s)=>{ let p=decodeURIComponent(q.url.split('?')[0]); if(p==='/')p='/index.html';
  fs.readFile(path.join(ROOT,p),(e,d)=>{ if(e){s.writeHead(404);return s.end('nf');} s.writeHead(200,{'Content-Type':MIME[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'}); s.end(d); }); });
const wait = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  await new Promise(r=>server.listen(9342,r));
  const b = await puppeteer.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless:'new', protocolTimeout:600000, args:['--enable-gpu','--use-angle=d3d11','--ignore-gpu-blocklist','--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({width:1200,height:900});
  const errs=[]; pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto('http://127.0.0.1:9342/index.html?v='+Date.now(),{waitUntil:'load'});
  await pg.waitForFunction(()=>window.__twin && window.__twin.ready,{timeout:180000});
  await wait(500);

  const r = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin;
    v.scene.updateMatrixWorld(true);
    const out = { batches: [], regionTris: {}, node01: null };
    // 全部 BATCH（scene 下）
    v.scene.traverse(o => {
      if (!o.isMesh || !/^BATCH_/.test(o.name)) return;
      const geo=o.geometry, bb=new THREE.Box3().setFromObject(o);
      out.batches.push({ n:o.name, tris:geo.index?geo.index.count/3:0, visible:o.visible,
        bb:[bb.min.toArray().map(x=>+x.toFixed(3)), bb.max.toArray().map(x=>+x.toFixed(3))] });
    });
    // 末端放置台区域 cube：x -0.941~-0.077 / y 1.650~2.128 / z 0.653~1.082
    const X0=-0.945,X1=-0.073,Z0=0.649,Z1=1.086,Y0=1.646,Y1=2.132;
    const tally = (mesh) => {
      const g=mesh.geometry, pos=g.attributes.position, idx=g.index;
      if(!idx) return 0;
      const m=mesh.matrixWorld, a=new THREE.Vector3();
      let n=0;
      for(let i=0;i<idx.count;i+=3){
        let cx=0,cy=0,cz=0;
        for(let k=0;k<3;k++){ a.fromBufferAttribute(pos, idx.getX(i+k)).applyMatrix4(m); cx+=a.x; cy+=a.y; cz+=a.z; }
        cx/=3; cy/=3; cz/=3;
        if(cx>X0&&cx<X1&&cy>Y0&&cy<Y1&&cz>Z0&&cz<Z1) n++;
      }
      return n;
    };
    v.scene.traverse(o=>{
      if(!o.isMesh) return;
      const n = tally(o);
      if(n>0) out.regionTris[o.name] = { tris:n, batch:/^BATCH_/.test(o.name), visible:o.visible };
    });
    // 工装01 本身
    const n01 = v.root.getObjectByName('工作台_工装01') || v.scene.getObjectByName('工作台_工装01');
    if(n01){
      const bb=new THREE.Box3().setFromObject(n01);
      out.node01 = { visible:n01.visible, parent:n01.parent&&n01.parent.name||n01.parent&&n01.parent.type,
        tris:n01.geometry.index?n01.geometry.index.count/3:0, inRegion:tally(n01),
        materials:(()=>{const a=[];const mat=n01.material;a.push({name:mat.name,color:'#'+mat.color.getHexString(),metal:mat.metalness,rough:mat.roughness});return a;})(),
        bb:[bb.min.toArray().map(x=>+x.toFixed(3)), bb.max.toArray().map(x=>+x.toFixed(3))] };
    }
    return out;
  });
  console.log('=== BATCH (scene 下) ===');
  r.batches.forEach(x=>console.log(' ', x.visible?'V':'-', x.n.padEnd(26), String(x.tris).padStart(8), 'tris  ', x.bb[0].join(', '), '~', x.bb[1].join(', ')));
  console.log('\n=== 落在末端放置台区域内的三角面 ===');
  Object.entries(r.regionTris).sort((a,b)=>b[1].tris-a[1].tris).forEach(([k,x])=>
    console.log(' ', (x.batch?'[B]':'   '), (x.visible?'V':'-'), k.padEnd(28), String(x.tris).padStart(8)));
  console.log('\n=== 工装01 ===', JSON.stringify(r.node01,null,1));
  console.log('errs', errs);
  await b.close(); server.close();
})();
