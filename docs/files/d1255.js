// 正确验证：流程六夹散热器时，爪指内缘是否真正夹住散热器两侧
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
  await new Promise(r => server.listen(9276, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9276/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +(n * 1000).toFixed(2);
    const f = (n, d = 4) => +n.toFixed(d);
    const bb = o => new T.Box3().setFromObject(o);
    const gj = v.gripJaw;

    // 跑到流程六 i=6（爪指夹住散热器）
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg >= 6) break;
      fa.update(0.02);
    }
    const hs = fa.heatSink || fa.heat;
    const hb = bb(hs);
    const nb = bb(gj.n), pb = bb(gj.p);
    out.push(`gapNow=${gj.gapNow}`);
    out.push(`散热器 bbox: z ${f(hb.min.z)}~${f(hb.max.z)} (深${mm(hb.max.z-hb.min.z)})  x ${f(hb.min.x)}~${f(hb.max.x)}  y ${f(hb.min.y)}~${f(hb.max.y)}`);
    out.push(`N爪 z ${f(nb.min.z)}~${f(nb.max.z)}  x ${f(nb.min.x)}~${f(nb.max.x)}`);
    out.push(`P爪 z ${f(pb.min.z)}~${f(pb.max.z)}  x ${f(pb.min.x)}~${f(pb.max.x)}`);

    // 爪指开合方向：比较 N/P 中心哪个轴差得最大
    const nc = nb.getCenter(new T.Vector3()), pc = pb.getCenter(new T.Vector3());
    const dx = Math.abs(nc.x - pc.x), dy = Math.abs(nc.y - pc.y), dz = Math.abs(nc.z - pc.z);
    out.push(`N-P 中心差: dx=${mm(dx)} dy=${mm(dy)} dz=${mm(dz)}  → 开合轴=${dx>dy&&dx>dz?'x':dy>dz?'y':'z'}`);

    // 沿开合轴（z）算爪指内距与件宽的咬合
    const axis = 'z';
    const nMin = nb.min[axis], nMax = nb.max[axis], pMin = pb.min[axis], pMax = pb.max[axis];
    // N 在正侧还是负侧？
    const nC = nc[axis], pC = pc[axis];
    let innerGap;
    if (nC > pC) innerGap = nMin - pMax; else innerGap = pMin - nMax;
    out.push(`爪指内距(沿${axis}) = ${mm(innerGap)}mm  件宽 = ${mm(hb.max[axis]-hb.min[axis])}mm`);
    const bite = (hb.max[axis] - hb.min[axis]) - innerGap;
    out.push(`咬入量 = ${mm(bite)}mm（正=夹住，负=悬空），单边 ${mm(bite/2)}mm`);

    // 爪指与件在开合轴方向的覆盖
    const jawLo = Math.min(nMin, pMin), jawHi = Math.max(nMax, pMax);
    out.push(`爪指外廓 ${f(jawLo)}~${f(jawHi)}，件 ${f(hb.min[axis])}~${f(hb.max[axis])}`);
    out.push(`件是否完全在爪指之间：${jawLo <= hb.min[axis] && jawHi >= hb.max[axis]}`);
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
