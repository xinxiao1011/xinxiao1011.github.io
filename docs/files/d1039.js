// 第三格中心：从 y=2.45 与 2.30 起的两条竖射线，列出全部命中（名称/高度）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});

(async () => {
  await new Promise(r => server.listen(9248, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9248/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const rc = new THREE.Raycaster();
    const L = [];
    const dump = (px, pz, y0, tag) => {
      rc.set(new THREE.Vector3(px, y0, pz), new THREE.Vector3(0, -1, 0));
      const hits = rc.intersectObject(v.scene, true).filter(h => h.object.isMesh);
      L.push(`--- ${tag}  (x=${px.toFixed(4)}, z=${pz.toFixed(4)}，从 y=${y0})  ${hits.length} 层`);
      for (const h of hits) {
        let q = h.object, nm = '', vis = true;
        while (q) { if (!nm && q.name) nm = q.name; if (!q.visible) vis = false; q = q.parent; }
        L.push(`     y=${h.point.y.toFixed(4)}  ${nm}${vis ? '' : ' [hidden]'} ×${h.object.material.side}`);
      }
    };
    dump(-0.0802, -1.2356, 2.45, '第三格 全层');
    dump(0.1107, -1.2356, 2.45, '第二格 全层');
    // FLOW_BOX 世界包围盒
    const fb = v.flowAction && v.flowAction.box;
    if (fb) {
      const bb = new THREE.Box3().setFromObject(fb);
      L.push(`FLOW_BOX visible=${fb.visible} AABB x[${bb.min.x.toFixed(4)},${bb.max.x.toFixed(4)}] y[${bb.min.y.toFixed(4)},${bb.max.y.toFixed(4)}] z[${bb.min.z.toFixed(4)},${bb.max.z.toFixed(4)}]`);
    }
    // 我方盒子
    v.scene.traverse(o => {
      if (o.isMesh && /^补_盒台盒子/.test(o.name)) {
        const bb = new THREE.Box3().setFromObject(o);
        L.push(`${o.name} visible=${o.visible} y[${bb.min.y.toFixed(4)},${bb.max.y.toFixed(4)}] x[${bb.min.x.toFixed(4)},${bb.max.x.toFixed(4)}]`);
      }
      if (o.isMesh && /^补_盒台底板/.test(o.name)) {
        const bb = new THREE.Box3().setFromObject(o);
        L.push(`${o.name} y[${bb.min.y.toFixed(4)},${bb.max.y.toFixed(4)}] x[${bb.min.x.toFixed(4)},${bb.max.x.toFixed(4)}]`);
      }
    });
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
