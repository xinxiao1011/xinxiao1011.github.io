// 第 109 轮：标签与部件树核对
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.stl': 'model/stl', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9397, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9397/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await wait(600);
  const r = await pg.evaluate(() => {
    const v = window.__twin;
    const lb = (v.labels || []).map(o => ({ t: o.text || o.label || o.cn || '', keys: Object.keys(o).slice(0, 6) }));
    const tree = (v.tree && v.tree.length) ? v.tree : null;
    const leaves = [];
    v.meshes.forEach(m => leaves.push(m.userData.cn || m.name));
    return {
      nLabel: (v.labels || []).length,
      labels: (v.labels || []).map(o => o.text || o.cn || (o.el && o.el.textContent) || '?'),
      treeRows: document.querySelectorAll('#tree .row, #partTree .row, .tree-leaf').length,
      hasPlace: leaves.filter(s => /末端放置台/.test(s)).length,
      hasValve: leaves.filter(s => /点胶阀/.test(s)).length,
      hasGong06: leaves.filter(s => /工装06|工装89|工装90|工装91/.test(s)).length,
      parts: v.meshes.length,
    };
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close(); server.close();
})();
