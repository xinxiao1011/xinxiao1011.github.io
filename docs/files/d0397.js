// 打印新手臂各件的世界包围盒，检查尺寸/位置是否合理
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9174, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 600, height: 480 });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error' || /IRB1200/.test(m.text())) errs.push(m.type() + ': ' + m.text()); });
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await pg.goto('http://127.0.0.1:9174/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 }).catch(e => errs.push('timeout'));
  await new Promise(r => setTimeout(r, 600));
  const out = await pg.evaluate(() => {
    const v = window.__twin, L = [];
    const f = n => n.toFixed(3);
    v.root.traverse(o => {
      if (!o.isMesh || !/^IRB_/.test(o.name)) return;
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
      L.push(`${o.name.padEnd(20)} tri=${(o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3) | 0} w=(${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)})~(${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)})`);
    });
    return L.join('\n');
  });
  console.log(out);
  console.log('LOGS:\n' + errs.slice(0, 20).join('\n'));
  await b.close(); server.close();
})();
