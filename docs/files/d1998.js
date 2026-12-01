// 数值验证：盒子沉入固定台内腔后，盒底 vs 内腔底/边框顶 的关系
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9195, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  await pg.goto('http://127.0.0.1:9195/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  const out = await pg.evaluate(() => {
    const THREE = window.__THREE;
    const v = window.__twin;
    const L = [];
    const f = n => (+n).toFixed(4);
    const a = v.multiAction;

    // 盒子几何：body 0.11x0.117x0.11 + lid 0.11x0.02x0.11
    // box.position 是 group 原点 = body 中心
    const boxY = a.box.position.y;
    const bodyHalf = 0.117 / 2;
    const lidHalf = 0.02 / 2;
    const boxBottom = boxY - bodyHalf;   // 盒底
    const boxTop = boxY + bodyHalf;      // body 顶
    const lidTop = boxY + bodyHalf;      // lid 在 body 顶

    // 工装45 内腔数据（已探测）
    const cavityBottom = 1.9660;   // 内腔底面
    const rimTop = 2.0577;         // 边框顶

    L.push('盒子 body 底 = ' + f(boxBottom));
    L.push('盒子 body 顶 = ' + f(boxTop));
    L.push('固定台内腔底 = ' + f(cavityBottom));
    L.push('固定台边框顶 = ' + f(rimTop));
    L.push('盒底 - 内腔底 = ' + f(boxBottom - cavityBottom) + ' m (≈0 表示盒底贴内腔底)');
    L.push('盒顶 - 边框顶 = ' + f(boxTop - rimTop) + ' m (>0 表示盒子露出口)');
    L.push('盒子沉入深度 = ' + f(rimTop - boxBottom) + ' m');

    // 确认盒子 xz 在内腔范围内
    L.push('盒子 x=' + f(a.box.position.x) + ' z=' + f(a.box.position.z));
    L.push('内腔 x∈[0.2412,0.5919] z∈[-0.2064,0.4530]');
    const inX = a.box.position.x > 0.2412 && a.box.position.x < 0.5919;
    const inZ = a.box.position.z > -0.2064 && a.box.position.z < 0.4530;
    L.push('盒子 xz 在内腔内 = ' + (inX && inZ));

    return L.join('\n');
  });
  console.log(out);
  await b.close(); server.close();
})();
