// 流程三交付截图
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9297, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1400, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9297/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(900);

  const shots = [
    { n: '_f3_00_attach.png', seg: 2, frac: 0.02, cam: [[-1.62, 2.66, 1.66], [-0.684, 2.34, 0.867], 24], note: '法兰盘压住阀顶（吸附瞬间）' },
    { n: '_f3_01_pick.png', seg: 2, frac: 0.55, cam: [[-1.62, 2.66, 1.66], [-0.684, 2.38, 0.867], 24], note: '拔出座孔' },
    { n: '_f3_02_carry.png', seg: 3, frac: 0.45, cam: [[-0.95, 3.05, 2.10], [0.02, 2.28, 0.24], 32], note: '搬运中' },
    { n: '_f3_03_glue.png', seg: 6, frac: 0.45, cam: [[0.95, 2.32, 0.44], [0.53, 2.10, -0.12], 26], note: '涂胶侧视' },
    { n: '_f3_04_glued.png', seg: 10, frac: 0.1, cam: [[0.95, 2.32, 0.44], [0.53, 2.10, -0.12], 26], note: '涂胶完成' },
    { n: '_f3_05_top.png', seg: 10, frac: 0.1, cam: [[0.60, 2.56, 0.08], [0.533, 2.02, -0.122], 20], note: '涂胶俯视' },
    { n: '_f3_06_back.png', seg: 13, frac: 0.35, cam: [[-1.62, 2.66, 1.66], [-0.684, 2.34, 0.867], 24], note: '插回座孔' },
  ];

  for (const s of shots) {
    const ok = await pg.evaluate((st, sg, fr, cam) => {
      const v = window.__twin, T = window.__THREE, fa = v.flowAction, c = v.controls;
      fa.reset(); fa.trigger();
      if (c) { c.minDistance = 0.01; c.maxDistance = 200; c.enableDamping = false; }
      let g = 0;
      while (fa.active && g < 80000) {
        if (fa.stage === st && fa.seg === sg) break;
        fa.update(0.005); g++;
      }
      // 再走 frac 比例
      const dur = (fa.state().segDur || 1) * fr;
      let acc = 0;
      while (fa.active && acc < dur) { fa.update(0.005); acc += 0.005; g++; }
      const at = { stage: fa.stage, seg: fa.seg, held: fa.valveHeld, glue: fa.glueProgress };
      fa.active = false;
      const p = cam[0], t = cam[1];
      v.camera.fov = cam[2]; v.camera.updateProjectionMatrix();
      v.camera.position.set(p[0], p[1], p[2]);
      c.target.set(t[0], t[1], t[2]); c.update();
      v.camera.lookAt(t[0], t[1], t[2]); v.camera.updateMatrixWorld(true);
      return at;
    }, 2, s.seg, s.frac, s.cam);
    await wait(400);
    await pg.screenshot({ path: ROOT + '/' + s.n });
    console.log(`${s.n}  seg=${ok.seg} held=${ok.held} glue=${ok.glue}  ${s.note}`);
  }

  // HMI（流程三进行中）
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, c = v.controls;
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g < 80000) { if (fa.stage === 2 && fa.seg === 7) break; fa.update(0.005); g++; }
    let acc = 0; while (fa.active && acc < 0.6) { fa.update(0.005); acc += 0.005; }
    fa.active = false;
    const p = new T.Vector3().setFromMatrixPosition(v.hmiPanel.matrixWorld);
    const n = new T.Vector3(0.8310, 0.5562, 0).normalize();
    v.camera.fov = 29; v.camera.updateProjectionMatrix();
    v.camera.position.copy(p).addScaledVector(n, 1.36);
    c.target.copy(p); c.update(); v.camera.lookAt(p); v.camera.updateMatrixWorld(true);
  });
  await wait(450);
  await pg.screenshot({ path: ROOT + '/_f3_07_hmi.png' });
  console.log('_f3_07_hmi.png  流程三运行中 HMI');

  // 完成态 + 全景
  await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, c = v.controls;
    fa.reset(); fa.trigger();
    let g = 0; while (fa.active && g < 80000) { fa.update(0.02); g++; }
    fa.active = false;
    const p = new T.Vector3().setFromMatrixPosition(v.hmiPanel.matrixWorld);
    const n = new T.Vector3(0.8310, 0.5562, 0).normalize();
    v.camera.fov = 29; v.camera.updateProjectionMatrix();
    v.camera.position.copy(p).addScaledVector(n, 1.36);
    c.target.copy(p); c.update(); v.camera.lookAt(p); v.camera.updateMatrixWorld(true);
  });
  await wait(450);
  await pg.screenshot({ path: ROOT + '/_f3_08_hmi_done.png' });
  console.log('_f3_08_hmi_done.png  完成态 HMI');

  await pg.evaluate(() => {
    const v = window.__twin, c = v.controls;
    v.camera.fov = 42; v.camera.updateProjectionMatrix();
    v.camera.position.set(-1.35, 3.35, 2.55);
    c.target.set(0.10, 2.16, -0.30); c.update();
    v.camera.lookAt(0.10, 2.16, -0.30); v.camera.updateMatrixWorld(true);
  });
  await wait(450);
  await pg.screenshot({ path: ROOT + '/_f3_09_default.png' });
  console.log('_f3_09_default.png  完成态全景');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
