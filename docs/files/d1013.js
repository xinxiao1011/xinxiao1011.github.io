// 探针：确认合批后夹爪部件的渲染归属（哪些 BATCH 挂在 RIG_J6 下包含夹爪）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9205, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9205/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const v = window.__twin; const L = [];
    const gripNames = ['补_夹爪_蓝色本体','补_夹爪_指-1','补_夹爪_指1','补_夹爪_爪头-1','补_夹爪_爪头1','补_夹爪_法兰','补_夹爪_导向块','补_夹爪_过渡块','补_夹爪_气管接头'];
    L.push('--- 夹爪部件状态 ---');
    for (const n of gripNames) {
      const o = v.root.getObjectByName(n);
      if (!o) { L.push(`${n} MISSING`); continue; }
      L.push(`${n} visible=${o.visible} mat=${o.material ? (o.material.name||'anon') : 'none'}`);
    }
    L.push('--- 挂在 RIG_J6 下的 mesh（跟随夹爪）---');
    const j6 = v.root.getObjectByName('RIG_J6');
    if (j6) j6.traverse(x => { if (x.isMesh) L.push(`  ${x.name} visible=${x.visible} isBatch=${!!(x.userData&&x.userData.isBatch)}`); });
    L.push('--- 所有 BATCH ---');
    for (const m of v.batches || []) {
      L.push(`BATCH ${m.name} parent=${m.parent?m.parent.name:'scene'} visible=${m.visible}`);
    }
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
