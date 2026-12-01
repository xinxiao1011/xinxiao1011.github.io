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
  await new Promise(r => server.listen(9260, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9260/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const L = [];
    const bb = new THREE.Box3();
    v.scene.traverse(o => {
      if (!/工装105/.test(o.name || '')) return;
      bb.setFromObject(o);
      const pr = o.geometry && o.geometry.parameters ? JSON.stringify(o.geometry.parameters) : '';
      L.push(`name=${o.name} type=${o.type} visible=${o.visible} mesh=${!!o.isMesh}`);
      L.push(`  AABB x[${bb.min.x.toFixed(4)},${bb.max.x.toFixed(4)}] y[${bb.min.y.toFixed(4)},${bb.max.y.toFixed(4)}] z[${bb.min.z.toFixed(4)},${bb.max.z.toFixed(4)}]`);
      L.push(`  size ${(bb.max.x-bb.min.x).toFixed(4)} x ${(bb.max.y-bb.min.y).toFixed(4)} x ${(bb.max.z-bb.min.z).toFixed(4)}  geo=${pr}`);
      L.push(`  scale=${o.getWorldScale(new THREE.Vector3()).toArray().map(n=>n.toFixed(4)).join(',')}`);
      let ch = 0; o.traverse(() => ch++);
      L.push(`  子节点数=${ch}  材质=${o.material ? (o.material.color ? '#'+o.material.color.getHexString() : o.material.type) : 'none'}`);
    });
    // 顺便列出附近工装号，确认命名
    const names = [];
    v.scene.traverse(o => { if (/工装1[0-9][0-9]/.test(o.name || '')) names.push(o.name); });
    L.push('附近工装号: ' + [...new Set(names)].sort().join(', '));
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
