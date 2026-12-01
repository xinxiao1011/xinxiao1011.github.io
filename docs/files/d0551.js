// 连跑两轮：确认复位后第二轮同样跑得通（件/芯片归位、终态一致）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
(async () => {
  await new Promise(r => server.listen(9282, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9282/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));
  const L = await pg.evaluate(() => {
    const fa = window.__twin.flowAction, out = [], f = n => +n.toFixed(5);
    const run = (n) => {
      const ok = n === 0 ? fa.trigger() : fa.trigger();
      let g = 0;
      while (fa.active && g++ < 20000) fa.update(0.02);
      const h = fa.heat.position, c = fa.chip.position;
      out.push(`第 ${n + 1} 轮：trigger=${ok} 用时 ${f(fa.elapsed)}s 帧=${g} 件底=(${f(h.x)}, ${f(h.y)}, ${f(h.z)}) 芯片底=(${f(c.x)}, ${f(c.y)}, ${f(c.z)}) toolHeld=${fa.toolHeld} cycles=${fa.cycleCount}`);
    };
    run(0);
    fa.reset();
    const h0 = fa.heat.position, c0 = fa.chip.position;
    out.push(`复位后：件=(${f(h0.x)}, ${f(h0.y)}, ${f(h0.z)}) 芯片=(${f(c0.x)}, ${f(c0.y)}, ${f(c0.z)}) active=${fa.active}`);
    run(1);
    return out.join('\n');
  });
  console.log(L);
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
