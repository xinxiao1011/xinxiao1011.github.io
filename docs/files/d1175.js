// 第 53 轮：确认带面料块已删、盒子台盒子仍在、流程盒子材质仍在
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9152, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 900 });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await pg.goto('http://127.0.0.1:9152/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 700));
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const chips = [];
    v.scene.traverse(o => { if (/BELT_CHIP|工作台_工装149|工作台_工装140/.test(o.name)) chips.push(o.name + (o.visible ? '' : '(hidden)')); });
    const cass = v.meshes.filter(m => /盒台盒子/.test(m.name)).map(m => m.name + ' cn=' + m.userData.cn);
    return {
      parts: v.meshes.length,
      chipNodes: chips,
      beltGroups: v.belt ? v.belt.groups.length : null,
      chipsRemoved: v.belt ? !!v.belt.chipsRemoved : null,
      cassette: cass,
      chipMats: v.chipMats ? { body: v.chipMats.body && v.chipMats.body.color.getHexString(), lid: v.chipMats.lid && v.chipMats.lid.color.getHexString() } : null,
      boxMat: v.flowAction && v.flowAction.box ? (v.flowAction.box.children[0].material.color.getHexString()) : null,
      stats: v.stats,
    };
  });
  console.log(JSON.stringify(out, null, 1));
  console.log('--- console ---');
  console.log(errs.slice(0, 12).join('\n') || '(clean)');
  await b.close(); server.close();
})();
