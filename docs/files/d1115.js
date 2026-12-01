// 实测 setGripJawGap(mm) 对爪指 z 位置的影响，找出夹住 88.28mm 散热器所需的 mm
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
  await new Promise(r => server.listen(9272, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9272/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +(n * 1000).toFixed(2);
    const f = (n, d = 4) => +n.toFixed(d);
    const bb = o => new T.Box3().setFromObject(o);
    const gj = v.gripJaw;

    out.push(`half0=${mm(gj.half0)}mm (${f(gj.half0,6)} 世界)  gapTuckMM=${gj.gapTuckMM}`);
    out.push(`zN 跨度 [${mm(gj.zN[0])},${mm(gj.zN[1])}]mm  zP 跨度 [${mm(gj.zP[0])},${mm(gj.zP[1])}]mm  (相对轴线)`);

    // 先挂上夹爪，脱离几何保护，逐点设 gap
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg >= 3) break;   // i=3 已挂夹爪
      fa.update(0.02);
    }
    out.push(`已挂夹爪 toolHeld=${fa.toolHeld}`);

    // 逐点设 gap，量爪指 z 内距
    for (const gv of [10, 30, 50, 66, 80, 88.28, 100, 120, 145]) {
      v.setGripJawGap(gv);
      v.scene.updateMatrixWorld(true);
      const nb = bb(gj.n), pb = bb(gj.p);
      // 爪指开合沿 z：内距 = N.min.z - P.max.z（若 N 在 +z、P 在 -z）
      const gap = nb.min.z - pb.max.z;
      out.push(`gap=${gv}mm → 爪指内距 ${mm(gap)}mm  (N ${f(nb.min.z)}~${f(nb.max.z)}, P ${f(pb.min.z)}~${f(pb.max.z)})`);
    }
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
