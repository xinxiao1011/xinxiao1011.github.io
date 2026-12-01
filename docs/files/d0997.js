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
  await new Promise(r => server.listen(9261, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9261/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, L = [];
    const m = v.root && v.root.getObjectByName('工作台_工装105');
    L.push('root 能取到: ' + !!m);
    if (m) {
      L.push('parent=' + (m.parent && m.parent.name) + '  父链可见性:');
      let q = m, chain = [];
      while (q) { chain.push((q.name || q.type) + (q.visible ? '' : '(hidden)')); q = q.parent; }
      L.push('  ' + chain.join(' < '));
      L.push('geometry.boundingBox=' + (m.geometry.boundingBox ? JSON.stringify(m.geometry.boundingBox.min) + '~' + JSON.stringify(m.geometry.boundingBox.max) : 'null'));
      // 世界盒
      const bb = new THREE.Box3().setFromObject(m);
      L.push('世界盒 y[' + bb.min.y.toFixed(4) + ',' + bb.max.y.toFixed(4) + '] x[' + bb.min.x.toFixed(4) + ',' + bb.max.x.toFixed(4) + '] z[' + bb.min.z.toFixed(4) + ',' + bb.max.z.toFixed(4) + ']');
      L.push('matrixWorld identity=' + m.matrixWorld.equals(new THREE.Matrix4()));
      L.push('当前标注数=' + (v.labels ? v.labels.length : -1));
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
