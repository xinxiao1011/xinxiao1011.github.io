// 检查：流程四「夹住散热器」时，夹爪指尖与散热器是否互相吃进去（grip=1 → 指内距 53 mm < 件宽 88.3）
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
  await new Promise(r => server.listen(9259, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1100, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9259/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const L = await pg.evaluate(async () => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, out = [];
    const f = n => +n.toFixed(4);
    fa.reset();
    fa.takeHeat();
    fa.heat.position.set(0.533, 2.0179, -0.122);
    fa.heat.visible = true;
    fa.setToolMounted(true);
    const g = fa.gripPoint();

    const measure = (gv) => {
      fa.setGrip(gv);
      v.scene.updateMatrixWorld(true);
      const bl = new T.Box3().setFromObject(v.root.getObjectByName('补_夹爪_爪头-1'));
      const br = new T.Box3().setFromObject(v.root.getObjectByName('补_夹爪_爪头1'));
      return { gv, inner: +(br.min.x - bl.max.x).toFixed(4), lx: [f(bl.min.x), f(bl.max.x)], rx: [f(br.min.x), f(br.max.x)] };
    };
    out.push('散热器 x 0.4889~0.5771（宽 88.28）  gripPoint.y=' + f(g.y));
    for (const gv of [0, 0.15, 0.18, 0.2, 0.5, 1]) {
      const m = measure(gv);
      out.push(`grip=${gv}  指内距 ${m.inner}m  左指 x[${m.lx}] 右指 x[${m.rx}]`);
    }
    fa.setGrip(0); fa.setToolMounted(false);
    return out;
  });
  L.forEach(l => console.log(l));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
