// 探针：末端放置台、夹爪各部件运行态世界坐标、父级链、可见性
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9201, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9201/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await pg.evaluate(() => { const v = window.__twin; v.setAnimationPlaying(false); if (v.mixer) v.mixer.setTime(0); v.root.updateMatrixWorld(true); });
  const out = await pg.evaluate(() => {
    const THREE = window.__THREE; const v = window.__twin; const L = []; const f = n => (+n).toFixed(4);
    const bbox = n => { const o = v.root.getObjectByName(n); if (!o) return n + ' MISSING';
      const bb = new THREE.Box3().setFromObject(o);
      return `${n} min=(${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)}) max=(${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)}) size=(${f(bb.max.x-bb.min.x)},${f(bb.max.y-bb.min.y)},${f(bb.max.z-bb.min.z)}) center=(${f((bb.min.x+bb.max.x)/2)},${f((bb.min.y+bb.max.y)/2)},${f((bb.min.z+bb.max.z)/2)})`; };
    L.push('=== 末端放置台(工装01) ===');
    L.push(bbox('工作台_工装01'));
    L.push('=== 夹爪各部件 ===');
    for (const n of ['补_夹爪_蓝色本体','补_夹爪_指-1','补_夹爪_指1','补_夹爪_爪头-1','补_夹爪_爪头1','补_夹爪_法兰','补_夹爪_导向块','补_夹爪_过渡块','补_夹爪_气管接头']) L.push(bbox(n));
    L.push('=== 末端法兰 ===');
    L.push(bbox('IRB_J6_FLANGE'));
    L.push('=== RIG_J6 ===');
    const j6 = v.root.getObjectByName('RIG_J6'); if (j6) { const p = j6.getWorldPosition(new THREE.Vector3()); L.push(`RIG_J6 world=(${f(p.x)},${f(p.y)},${f(p.z)})`); }
    L.push('=== 夹爪父级链 ===');
    const grip = v.root.getObjectByName('补_夹爪_蓝色本体');
    if (grip) { let p = grip.parent, chain = []; while (p) { chain.push(p.name); p = p.parent; } L.push('父链: ' + chain.join(' -> ')); }
    L.push('=== 可见性 ===');
    for (const n of ['补_夹爪_蓝色本体','补_夹爪_指-1','补_夹爪_爪头1','补_夹爪_法兰']) { const o = v.root.getObjectByName(n); L.push(`${n} visible=${o ? o.visible : 'MISSING'}`); }
    // 末端放置台的顶面 y
    const p01 = v.root.getObjectByName('工作台_工装01');
    if (p01) { const bb = new THREE.Box3().setFromObject(p01); L.push(`末端放置台顶面 y=${f(bb.max.y)}`); }
    // 末端放置台周边零件（找工具架上的夹爪放置位）
    L.push('=== 末端放置台附近零件 ===');
    if (p01) {
      const bb = new THREE.Box3().setFromObject(p01).expandByScalar(0.4);
      const near = [];
      v.root.traverse(x => { if (!x.isMesh || x === p01) return; const b2 = new THREE.Box3().setFromObject(x); if (b2.intersectsBox(bb)) near.push(x.name); });
      L.push(near.join(', '));
    }
    return L.join('\n');
  });
  fs.writeFileSync(path.join(ROOT, '_checks/probe_grip2.txt'), out);
  console.log(out);
  await b.close(); server.close();
})();
