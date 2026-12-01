// 穷举盒子台附近的实物：按包围盒中心 x 排序，找出三个盒子/格位，并投影到屏幕
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); }); });
(async () => {
  await new Promise(r => server.listen(9208, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  pg.on('console', m => { const t = m.text(); if (/Twin|缺失|warn/i.test(t)) console.log('[page] ' + t); });
  await pg.goto('http://127.0.0.1:9208/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, L = [], f = n => (+n).toFixed(4);
    // 盒子台局部区域：把每个 mesh 的世界包围盒与这个区域求交
    const REGION = new THREE.Box3(new THREE.Vector3(-0.35, 2.04, -1.55), new THREE.Vector3(0.55, 2.30, -0.95));
    const rows = [];
    v.root.updateMatrixWorld(true);
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const bb = new THREE.Box3().setFromObject(o);
      if (!bb.isEmpty() && bb.intersectsBox(REGION)) {
        const c = bb.getCenter(new THREE.Vector3());
        const s = bb.max.clone().sub(bb.min);
        rows.push({ name: o.name || '(no name)', cx: c.x, cy: c.y, cz: c.z, sx: s.x, sy: s.y, sz: s.z, cn: (o.userData && o.userData.cn) || '' });
      }
    });
    rows.sort((a, b) => a.cx - b.cx);
    L.push('区域内 mesh 数=' + rows.length + '（按 x 升序）');
    rows.forEach((r, i) => {
      L.push(`[${i}] x=${f(r.cx)} y=${f(r.cy)} z=${f(r.cz)} size=(${f(r.sx)},${f(r.sy)},${f(r.sz)}) name=${r.name} cn=${r.cn}`);
    });
    // 所有含 149/140/盒 的节点
    const hits = [];
    v.root.traverse(o => { if (o.name && /149|140|盒/.test(o.name)) hits.push(o.type + ' ' + o.name); });
    L.push('--- 含 149/140/盒 的节点 ---');
    L.push(hits.join('\n'));
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
