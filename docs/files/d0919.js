// 压合光圈可见性排查：强制点亮 + 报告状态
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
  await new Promise(r => server.listen(9257, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9257/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const info = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction, f = n => +n.toFixed(4);
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 40000) {
      if (fa.stage === 4 && fa.seg === 7 && (fa.t / (fa.state().segDur || 1)) >= 0.5) break;
      fa.update(0.02); g++;
    }
    fa.active = false;
    v.scene.updateMatrixWorld(true);
    // 强制点亮，便于确认几何/位置对不对
    fa.bondFX.visible = true;
    fa.bondRing0.scale.setScalar(1.9);
    fa.bondRing0.material.opacity = 0.9;
    fa.bondRing1.scale.setScalar(1.3);
    fa.bondRing1.material.opacity = 0.7;
    const p0 = fa.bondRing0.getWorldPosition(new window.__THREE.Vector3());
    return {
      fxVisible: fa.bondFX.visible,
      ring0: { pos: [f(p0.x), f(p0.y), f(p0.z)], op: fa.bondRing0.material.opacity, scale: f(fa.bondRing0.scale.x) },
      heatY: f(fa.heat.position.y), bond: f(fa.bondPress),
    };
  });
  console.log(JSON.stringify(info));

  await pg.evaluate(() => {
    const v = window.__twin, c = v.camera;
    v.setAutoRotate(false); v.setAnimationPlaying(false);
    document.querySelectorAll('.overlay').forEach(e => e.remove());
    c.fov = 20; c.updateProjectionMatrix(); c.position.set(0.98, 2.12, 0.42);
    v.controls.minDistance = 0.01; v.controls.maxDistance = 300;
    v.controls.target.set(0.533, 2.030, -0.122); v.controls.update();
    c.lookAt(0.533, 2.030, -0.122); c.updateMatrixWorld(true);
  });
  await wait(450);
  await pg.screenshot({ path: path.join(ROOT, '_checks/p5ring_forced.png') });
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
