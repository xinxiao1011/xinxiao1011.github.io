// 找「真夹爪内距 = 咬住 88.28mm 散热器」对应的 grip 值，并验证爪垫位置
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
  await new Promise(r => server.listen(9274, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9274/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +(n * 1000).toFixed(2);
    const f = (n, d = 4) => +n.toFixed(d);
    const bb = o => new T.Box3().setFromObject(o);
    const gj = v.gripJaw;
    const jawGapZ = () => { const nb = bb(gj.n), pb = bb(gj.p); return nb.min.z - pb.max.z; };

    // 跑到流程六 i=3 挂夹爪后（脱离几何保护，可自由设 gap）
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg >= 3 && s.seg < 5) break;
      fa.update(0.02);
    }

    // 散热器在流程六被夹时的 z 范围（=盖子台最左格位置，件宽 88.28 沿 z）
    // 直接量当前散热器（静止在推料台）的 z 深度
    const hs = fa.heatSink || fa.heat;
    const hb = bb(hs);
    out.push(`散热器当前 bbox z ${f(hb.min.z)}~${f(hb.max.z)} 深=${mm(hb.max.z-hb.min.z)} x ${f(hb.min.x)}~${f(hb.max.x)} 宽=${mm(hb.max.x-hb.min.x)}`);

    // grip -> gap 映射反推：gap = GAP_GRIP + (GAP_OPEN-GAP_GRIP)*(1-g)*0.5
    // 实测内距(mm) = 2.387*gap - 23.84（两个点拟合）。要内距=87mm(咬入1.28mm) → gap=(87+23.84)/2.387=46.44
    for (const gv of [0.5, 0.7, 0.85, 0.9, 0.95, 1.0]) {
      const gap = 45.4 + (66.0 - 45.4) * (1 - gv) * 0.5;
      v.setGripJawGap(gap);
      v.scene.updateMatrixWorld(true);
      out.push(`grip=${gv} → gap=${gap.toFixed(2)}mm → 爪指内距 ${mm(jawGapZ())}mm`);
    }

    // 直接按「内距=87mm」反推需要的 gap，再验证
    const needGap = (87 + 23.84) / 2.387;
    v.setGripJawGap(needGap);
    v.scene.updateMatrixWorld(true);
    out.push(`目标内距 87mm → 需 gap=${needGap.toFixed(2)}mm，实测内距 ${mm(jawGapZ())}mm`);
    // 反推 grip
    const needGrip = 1 - (needGap - 45.4) / (66.0 - 45.4) * 2;
    out.push(`对应 grip = 1 - (${needGap.toFixed(2)}-45.4)/20.6*2 = ${needGrip.toFixed(4)}`);
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
