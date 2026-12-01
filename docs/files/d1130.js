// 量清楚夹爪真实几何（注意：不能调 fa.update，否则 grip 会被段表覆盖回原值）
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
  await new Promise(r => server.listen(9265, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9265/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const mm = n => +(n * 1000).toFixed(2);

    // 让夹爪显形并挂到法兰（与流程四 i=3 之后同一状态）
    fa.setToolMounted(true);
    fa.setGripMounted(true);
    fa.setPose({ j1: 0, j2: 0.5, j3: 0.6, j5: 0.3 });

    const bbOf = nm => { const o = v.root.getObjectByName(nm); return o ? new T.Box3().setFromObject(o) : null; };

    for (const gv of [0, 0.10, 0.15, 0.172, 0.20, 0.30, 0.60, 1.0]) {
      fa.setGrip(gv);
      v.root.updateMatrixWorld(true);
      const gp = fa.gripPoint();
      const m = bbOf('补_夹爪_爪头-1'), p = bbOf('补_夹爪_爪头1');
      const fm = bbOf('补_夹爪_指-1'), fp = bbOf('补_夹爪_指1');
      out.push(`grip=${gv.toFixed(3)}  爪头内距=${mm(p.min.x - m.max.x)}  外廓=${mm(p.max.x - m.min.x)}  ` +
        `爪头y=[${mm(m.min.y - gp.y)}, ${mm(m.max.y - gp.y)}]  夹指内距=${mm(fp.min.x - fm.max.x)}  ` +
        `夹指y=[${mm(Math.min(fm.min.y, fp.min.y) - gp.y)}, ${mm(Math.max(fm.max.y, fp.max.y) - gp.y)}]  ` +
        `爪头z=[${mm(m.min.z - gp.z)}, ${mm(m.max.z - gp.z)}]`);
    }
    return out;
  });
  console.log(L.join('\n'));
  if (errs.length) console.log('ERR ' + errs.join('|'));
  await b.close(); server.close();
})();
