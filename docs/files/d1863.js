// 识别特效紧景：流程四 seg8（停在摄像头正下方）特写
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9250, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9250/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1400);

  const jump = async (seg, frac) => pg.evaluate((seg, frac) => {
    const v = window.__twin, fa = v.flowAction;
    if (fa.active) fa.stop();
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 20000) {
      if (fa.stage === 3 && fa.seg === seg && (fa.t / (fa.state().segDur || 1)) >= frac) break;
      fa.update(0.02); g++;
    }
    fa.active = false;
    return {
      seg: fa.seg, pos: fa.heat.position.toArray().map(n => +n.toFixed(3)),
      scanVis: !!(fa.scanPlane && fa.scanPlane.visible), edgeVis: !!(fa.scanEdges && fa.scanEdges.visible),
      scanY: fa.scanPlane ? +fa.scanPlane.position.y.toFixed(4) : null,
      edgeS: fa.scanEdges ? +fa.scanEdges.scale.x.toFixed(2) : null
    };
  }, seg, frac);

  const setCam = async (cp, ct, fv) => pg.evaluate((cp, ct, fv) => {
    const v = window.__twin, cam = v.camera;
    cam.fov = fv; cam.updateProjectionMatrix();
    cam.position.set(cp[0], cp[1], cp[2]);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 300;
    v.controls.target.set(ct[0], ct[1], ct[2]); v.controls.update();
    cam.lookAt(ct[0], ct[1], ct[2]); cam.updateMatrixWorld(true);
  }, cp, ct, fv);

  const st = await jump(8, 0.45);
  console.log('seg8 ' + JSON.stringify(st));
  await setCam([1.20, 2.24, 0.98], [0.914, 2.05, 0.755], 22);
  await wait(450);
  await pg.screenshot({ path: ROOT + '/_f4_scan_close.png' });

  const st2 = await jump(8, 0.80);
  console.log('seg8b ' + JSON.stringify(st2));
  await setCam([1.22, 2.18, 1.00], [0.914, 2.04, 0.760], 20);
  await wait(450);
  await pg.screenshot({ path: ROOT + '/_f4_scan_close2.png' });

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
