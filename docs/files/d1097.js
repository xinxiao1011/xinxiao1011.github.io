// 在流程六「夹散热器」实际位姿下，实测 setGripJawGap 与爪指内距的真实映射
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
  await new Promise(r => server.listen(9275, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9275/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +(n * 1000).toFixed(2);
    const f = (n, d = 4) => +n.toFixed(d);
    const bb = o => new T.Box3().setFromObject(o);
    const gj = v.gripJaw;

    // 跑到流程六 i=6（夹住散热器，爪指已在散热器两侧的正确位姿）
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg >= 6) break;
      fa.update(0.02);
    }
    const hs = fa.heatSink || fa.heat;
    const hb = bb(hs);
    out.push(`散热器 bbox z ${f(hb.min.z)}~${f(hb.max.z)} 深=${mm(hb.max.z-hb.min.z)}`);

    // 爪指两个包围盒中心，判断开合的真实世界方向
    const nbc = bb(gj.n).getCenter(new T.Vector3());
    const pbc = bb(gj.p).getCenter(new T.Vector3());
    out.push(`N爪中心 ${f(nbc.x)},${f(nbc.y)},${f(nbc.z)}  P爪中心 ${f(pbc.x)},${f(pbc.y)},${f(pbc.z)}`);
    out.push(`N-P 中心距 ${f(nbc.distanceTo(pbc))} 世界 = ${mm(nbc.distanceTo(pbc))}mm`);

    // 逐点设 gap，量两爪中心的世界距离（这才是真正的开合量）
    for (const gv of [20, 40, 46.72, 60, 80, 100, 120, 145]) {
      v.setGripJawGap(gv);
      v.scene.updateMatrixWorld(true);
      const nb = bb(gj.n), pb = bb(gj.p);
      const nc = nb.getCenter(new T.Vector3()), pc = pb.getCenter(new T.Vector3());
      out.push(`gap=${gv}mm → 中心距 ${mm(nc.distanceTo(pc))}mm  (N z ${f(nb.min.z)}~${f(nb.max.z)}, P z ${f(pb.min.z)}~${f(pb.max.z)})`);
    }
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
