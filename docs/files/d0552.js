// 流程七连跑两轮：终态一致 / 复位归零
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
  await new Promise(r => server.listen(9311, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9311/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = (n, d = 5) => (n == null ? 'null' : +n.toFixed(d));
    const snap = () => {
      v.scene.updateMatrixWorld(true);
      const bb = o => new T.Box3().setFromObject(o);
      const lb = bb(fa.lid), hb = bb(fa.heat), cb = bb(fa.chip);
      return {
        active: fa.active, elapsed: +fa.elapsed.toFixed(2), cycles: fa.state().cycles,
        lidY: +lb.min.y.toFixed(5), lidX: +((lb.min.x + lb.max.x) / 2).toFixed(5), lidZ: +((lb.min.z + lb.max.z) / 2).toFixed(5),
        heatY: +hb.min.y.toFixed(5), chipY: +cb.min.y.toFixed(5),
        vacX: +fa.vac.position.x.toFixed(4), vacY: +fa.vac.position.y.toFixed(4), vacZ: +fa.vac.position.z.toFixed(4),
        heldLid: fa.heldLid, toolHeld: fa.toolHeld, gripMounted: fa.gripMounted,
      };
    };
    const runOnce = () => {
      fa.trigger();
      let g = 0;
      while (fa.active && g++ < 30000) fa.update(0.02);
      return snap();
    };
    fa.reset();
    const r1 = runOnce();
    L.push(`第 1 轮 ${JSON.stringify(r1)}`);
    fa.reset();
    const r2 = runOnce();
    L.push(`第 2 轮 ${JSON.stringify(r2)}`);
    const same = ['lidY', 'lidX', 'lidZ', 'heatY', 'chipY', 'vacX', 'vacY', 'vacZ', 'elapsed'].every(k => r1[k] === r2[k]);
    L.push(`两轮终态完全一致：${same}`);
    L.push(`第二轮 cycles=${r2.cycles}（应 = 2）`);

    // 复位后
    fa.reset();
    v.scene.updateMatrixWorld(true);
    L.push(`复位后 active=${fa.active} elapsed=${f(fa.elapsed, 2)} lid=(${f(fa.lid.position.x, 4)},${f(fa.lid.position.y, 4)},${f(fa.lid.position.z, 4)}) visible=${fa.lid.visible}`);
    L.push(`复位后 vac=(${f(fa.vac.position.x, 4)},${f(fa.vac.position.y, 4)},${f(fa.vac.position.z, 4)})  heldLid=${fa.heldLid}`);
    return L.join('\n');
  });
  console.log(out);
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
