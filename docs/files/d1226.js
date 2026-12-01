// 拆开 FLOW_TOOL：每个子件的名字/尺寸/与盒-盖的间隙（确认「掌」不压盒盖）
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
  await new Promise(r => server.listen(9319, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1000, height: 760 });
  pg.on('pageerror', e => console.log('[err] ' + e.message));
  await pg.goto('http://127.0.0.1:9319/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1100);

  const L = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = (n, d = 4) => +(+n).toFixed(d);
    const mm = n => +((n) * 1000).toFixed(1);
    const bb = o => new T.Box3().setFromObject(o);

    // 跑到「夹紧」那一刻
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 50000) {
      const s = fa.state();
      if (s.stage === 7 && s.seg === 7) break;
      fa.update(0.02);
    }
    v.scene.updateMatrixWorld(true);
    out.push(`到位 stage=${fa.stage} seg=${fa.seg} grip=${f(fa.toolGrip, 3)} heldBox8=${fa.heldBox8}`);

    const bx = bb(fa.box), lb = bb(fa.lid);
    out.push(`盒 bbox x[${f(bx.min.x)},${f(bx.max.x)}] y[${f(bx.min.y)},${f(bx.max.y)}] z[${f(bx.min.z)},${f(bx.max.z)}]`);
    out.push(`盖 bbox x[${f(lb.min.x)},${f(lb.max.x)}] y[${f(lb.min.y)},${f(lb.max.y)}] z[${f(lb.min.z)},${f(lb.max.z)}]`);
    out.push('');
    out.push('=== FLOW_TOOL 子件 ===');
    const rows = [];
    const walk = (o, depth) => {
      if (!o.isMesh && !o.isGroup) return;
      if (o.isMesh) {
        const B = bb(o);
        const sz = B.getSize(new T.Vector3());
        const dump = (T2) => T2.isEmpty() ? null : {
          x: [B.min.x, B.max.x], y: [B.min.y, B.max.y], z: [B.min.z, B.max.z]
        };
        // 与盒 / 盖的「负间隙」（>0 表示有重叠）
        const ov = (A, C) => {
          const ix = Math.min(A.max.x, C.max.x) - Math.max(A.min.x, C.min.x);
          const iy = Math.min(A.max.y, C.max.y) - Math.max(A.min.y, C.min.y);
          const iz = Math.min(A.max.z, C.max.z) - Math.max(A.min.z, C.min.z);
          return (ix > 0 && iy > 0 && iz > 0) ? { ix: mm(ix), iy: mm(iy), iz: mm(iz), d: mm(Math.min(ix, iy, iz)) } : null;
        };
        const oB = ov(B, bx), oL = ov(B, lb);
        rows.push(`  ${'  '.repeat(depth)}${o.name || o.type}  ${mm(sz.x)}×${mm(sz.y)}×${mm(sz.z)} mm  y[${f(B.min.y)},${f(B.max.y)}]  x[${f(B.min.x)},${f(B.max.x)}]  z[${f(B.min.z)},${f(B.max.z)}]`
          + (oB ? `  ⚠ 与盒重叠 ${JSON.stringify(oB)}` : '')
          + (oL ? `  ⚠ 与盖重叠 ${JSON.stringify(oL)}` : ''));
      }
      for (const c of o.children) walk(c, o.isMesh ? depth : depth + 1);
    };
    walk(fa.tool, 0);
    rows.forEach(r => out.push(r));

    // 整个 tool 与盒/盖的总重叠
    const tb = bb(fa.tool);
    out.push('');
    out.push(`FLOW_TOOL 整体 bbox y[${f(tb.min.y)},${f(tb.max.y)}]  x[${f(tb.min.x)},${f(tb.max.x)}]  z[${f(tb.min.z)},${f(tb.max.z)}]`);
    out.push(`tool 最低点 − 盖顶 = ${mm(tb.min.y - lb.max.y)} mm（>0 才不压盖）`);
    out.push(`tool 最低点 − 盒顶 = ${mm(tb.min.y - bx.max.y)} mm`);

    // 爪口中心
    const gp = fa.gripPoint();
    out.push(`gripPoint (${f(gp.x)}, ${f(gp.y)}, ${f(gp.z)})`);
    const jP = bb(v.scene.getObjectByName('FLOW_TOOL_JAWP'));
    const jN = bb(v.scene.getObjectByName('FLOW_TOOL_JAWN'));
    out.push(`JAWP y[${f(jP.min.y)},${f(jP.max.y)}]  x[${f(jP.min.x)},${f(jP.max.x)}]  z[${f(jP.min.z)},${f(jP.max.z)}]`);
    out.push(`JAWN y[${f(jN.min.y)},${f(jN.max.y)}]  x[${f(jN.min.x)},${f(jN.max.x)}]`);
    out.push(`爪内距 ${mm(jP.min.x - jN.max.x)} mm  盒宽 ${mm(bx.max.x - bx.min.x)} mm  单边 ${mm((jP.min.x - jN.max.x - (bx.max.x - bx.min.x)) / 2)} mm`);
    out.push(`爪顶 ${f(Math.max(jP.max.y, jN.max.y))} − 盖底 ${f(lb.min.y)} = ${mm(Math.max(jP.max.y, jN.max.y) - lb.min.y)} mm（负=爪顶扎进盖）`);
    out.push(`爪底 ${f(Math.min(jP.min.y, jN.min.y))} − 盒底 ${f(bx.min.y)} = ${mm(Math.min(jP.min.y, jN.min.y) - bx.min.y)} mm`);
    out.push(`爪底 ${f(Math.min(jP.min.y, jN.min.y))} − 台面 2.0100 = ${mm(Math.min(jP.min.y, jN.min.y) - 2.01)} mm`);
    return out.join('\n');
  });
  console.log(L);
  await b.close(); server.close();
})();
