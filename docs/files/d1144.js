// 流程六夹散热器：实测真夹爪（gripSeated）爪指开合、散热器夹取面宽度、爪指与件的真实相对关系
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
  await new Promise(r => server.listen(9271, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9271/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +(n * 1000).toFixed(2);
    const f = (n, d = 4) => +n.toFixed(d);
    const bb = o => new T.Box3().setFromObject(o);

    // —— 真夹爪 gripJaw 几何 ——
    const gj = v.gripJaw;
    if (gj) {
      out.push(`[真夹爪 gripJaw] half0=${mm(gj.half0)}mm 自然内距=${mm(gj.half0 * 2)}mm  gapTuckMM=${gj.gapTuckMM}`);
      gj.n.updateMatrixWorld(true); gj.p.updateMatrixWorld(true);
      const nbb = bb(gj.n), pbb = bb(gj.p);
      out.push(`  N爪 x ${f(nbb.min.x)}~${f(nbb.max.x)} y ${f(nbb.min.y)}~${f(nbb.max.y)} z ${f(nbb.min.z)}~${f(nbb.max.z)}`);
      out.push(`  P爪 x ${f(pbb.min.x)}~${f(pbb.max.x)} y ${f(pbb.min.y)}~${f(pbb.max.y)} z ${f(pbb.min.z)}~${f(pbb.max.z)}`);
    }

    // —— 散热器几何（夹取面）——
    const hs = fa.heatSink || fa.heat;
    if (hs) {
      const hb = bb(hs);
      out.push(`[散热器] bbox x ${f(hb.min.x)}~${f(hb.max.x)} (宽${mm(hb.max.x-hb.min.x)}) y ${f(hb.min.y)}~${f(hb.max.y)} (高${mm(hb.max.y-hb.min.y)}) z ${f(hb.min.z)}~${f(hb.max.z)} (深${mm(hb.max.z-hb.min.z)})`);
    }

    // —— 跑到流程六「夹住散热器」之后（stage 5 从 0 起）——
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg >= 6) break;   // i=6 夹持跟随之后
      fa.update(0.02);
    }
    const st = fa.state();
    out.push(`[到位] stage=${st.stage} seg=${st.seg} toolHeld=${fa.toolHeld} toolGrip=${f(fa.toolGrip)}`);
    v.scene.updateMatrixWorld(true);
    if (gj) {
      const nbb = bb(gj.n), pbb = bb(gj.p);
      // 爪指开合沿 z（setGripJawGap 改 z）
      const gapZ = Math.abs(pbb.min.z - nbb.max.z);
      out.push(`[夹散热器时] 真夹爪两爪 z 内距=${mm(gapZ)}mm  (N z ${f(nbb.min.z)}~${f(nbb.max.z)}, P z ${f(pbb.min.z)}~${f(pbb.max.z)})`);
      const hb = bb(fa.heatSink || fa.heat);
      out.push(`  散热器 z ${f(hb.min.z)}~${f(hb.max.z)} 深=${mm(hb.max.z-hb.min.z)}`);
      out.push(`  爪指 z 是否覆盖件 z：N⊃件=${f(nbb.min.z)}<=${f(hb.min.z)} ${f(nbb.max.z)}>=${f(hb.max.z)}`);
      out.push(`  爪指 y ${f(Math.min(nbb.min.y,pbb.min.y))}~${f(Math.max(nbb.max.y,pbb.max.y))}  件 y ${f(hb.min.y)}~${f(hb.max.y)}`);
    }
    // gripJaw 当前 gapNow
    out.push(`gapNow=${gj ? gj.gapNow : 'n/a'}`);
    return out;
  });
  console.log(L.join('\n'));
  await b.close(); server.close();
})();
