// 对比：流程一夹盒子（正确基准）vs 流程六夹散热器，爪指真实内距与件宽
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
  await new Promise(r => server.listen(9273, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9273/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +(n * 1000).toFixed(2);
    const f = (n, d = 4) => +n.toFixed(d);
    const bb = o => new T.Box3().setFromObject(o);
    const gj = v.gripJaw;
    const jawGapZ = () => { const nb = bb(gj.n), pb = bb(gj.p); return nb.min.z - pb.max.z; };

    // —— 流程一 夹盒子 ——
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 0 && s.seg >= 5 && fa.toolGrip === 1) break;  // 夹住盒子后
      fa.update(0.02);
    }
    v.scene.updateMatrixWorld(true);
    let nb = bb(gj.n), pb = bb(gj.p);
    out.push(`[流程一夹盒子] toolGrip=${f(fa.toolGrip)} gapNow=${gj.gapNow} 爪指内距=${mm(jawGapZ())}mm`);
    const box = fa.box; if (box) { const b = bb(box); out.push(`  盒子 bbox z ${f(b.min.z)}~${f(b.max.z)} 深=${mm(b.max.z-b.min.z)}  x ${f(b.min.x)}~${f(b.max.x)} 宽=${mm(b.max.x-b.min.x)}`); }
    out.push(`  爪指 z: N ${f(nb.min.z)}~${f(nb.max.z)}  P ${f(pb.min.z)}~${f(pb.max.z)}`);

    // —— 流程六 夹散热器 ——
    fa.reset(); fa.trigger();
    g = 0;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg >= 6) break;
      fa.update(0.02);
    }
    v.scene.updateMatrixWorld(true);
    nb = bb(gj.n); pb = bb(gj.p);
    out.push(`[流程六夹散热器] toolGrip=${f(fa.toolGrip)} gapNow=${gj.gapNow} 爪指内距=${mm(jawGapZ())}mm`);
    const hs = fa.heatSink || fa.heat; if (hs) { const b = bb(hs); out.push(`  散热器 bbox z ${f(b.min.z)}~${f(b.max.z)} 深=${mm(b.max.z-b.min.z)}  x ${f(b.min.x)}~${f(b.max.x)} 宽=${mm(b.max.x-b.min.x)}`); }
    out.push(`  爪指 z: N ${f(nb.min.z)}~${f(nb.max.z)}  P ${f(pb.min.z)}~${f(pb.max.z)}`);

    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
