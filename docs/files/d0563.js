// 诊断：为什么 setGrip 后爪头 bbox 不变
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9264, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  await pg.goto('http://127.0.0.1:9264/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = n => +n.toFixed(6);
    const o = v.root.getObjectByName('补_夹爪_爪头1');
    out.push(`obj=${o.name} parent=${o.parent && o.parent.name} autoUpdate=${o.matrixAutoUpdate} pos=${f(o.position.x)}`);
    out.push(`chain: ${(() => { let s = [], p = o; while (p && s.length < 6) { s.push(p.name || p.type); p = p.parent; } return s.join(' < '); })()}`);
    for (const gv of [0, 0.5, 1]) {
      fa.setGrip(gv);
      v.root.updateMatrixWorld(true);
      const w = new T.Vector3().setFromMatrixPosition(o.matrixWorld);
      out.push(`grip=${gv} localX=${f(o.position.x)} worldX=${f(w.x)} mw[12]=${f(o.matrixWorld.elements[12])}`);
    }
    // 直接暴力改 matrixWorld 前先看 matrix
    out.push(`matrix[12]=${f(o.matrix.elements[12])}`);
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
