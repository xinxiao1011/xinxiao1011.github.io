// 完整验证：触发搬运动作，快进到结束，读取盒子最终位置
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9196, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9196/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const v = window.__twin;
    const a = v.multiAction;
    const f = n => (+n).toFixed(4);
    const L = [];
    a.trigger();
    // 快进：用大步长 update 直到动作结束
    let guard = 0;
    while (a.active && guard < 50000) {
      a.update(0.1);
      guard++;
    }
    L.push('动作结束 active=' + a.active + ' 迭代=' + guard);
    L.push('最终盒子位置 = (' + f(a.box.position.x) + ',' + f(a.box.position.y) + ',' + f(a.box.position.z) + ')');
    L.push('盒子 visible=' + a.box.visible);
    // 盒底 = body 底 = y - 0.0585
    L.push('盒底 y=' + f(a.box.position.y - 0.0585) + ' (内腔底=1.9660)');
    // 传送带恢复
    L.push('传送带 paused=' + (v.belt ? v.belt.paused : 'n/a'));
    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
