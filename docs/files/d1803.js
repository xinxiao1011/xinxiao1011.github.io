// 第 75 轮交付图：真实点击「暂停」后，散热器停在传送带中途、机械臂定格，面板显示「已暂停」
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
  await new Promise(r => server.listen(9254, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9254/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1500);

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(500);
  };
  const clickBtn = async (key) => {
    const pt = await pg.evaluate((k) => {
      const v = window.__twin, T = window.__THREE, cm = v.camera;
      const btn = (v._hmiBtns || []).find(x => x.userData.hmiBtn === k);
      btn.updateWorldMatrix(true, false);
      const p = new T.Vector3(); btn.getWorldPosition(p);
      const r = v.renderer.domElement.getBoundingClientRect();
      p.project(cm);
      return { x: (p.x * 0.5 + 0.5) * r.width + r.left, y: (-p.y * 0.5 + 0.5) * r.height + r.top };
    }, key);
    await pg.mouse.move(pt.x, pt.y); await wait(120);
    await pg.mouse.down(); await wait(70); await pg.mouse.up(); await wait(350);
    return pt;
  };

  await pg.evaluate(() => { window.__twin.flowAction.reset(); window.__twin.setAutoRotate(false); });
  await wait(500);

  // 面板对准，真实点「启动」
  await cam([2.55, 2.35, -0.75], [1.168, 2.056, -2.029], 30);
  console.log('启动 ' + JSON.stringify(await clickBtn('start')));

  // 快进到流程四「随带输送」中段（散热器正被皮带送往摄像头）
  const hit = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    let g = 0;
    while (fa.active && !fa.paused && g++ < 12000) {
      const s = fa.state();
      if (s.stage === 3 && s.seg === 7 && s.local >= 0.45) break;
      fa.update(0.02);
    }
    const s = fa.state();
    return { hit: s.stage === 3 && s.seg === 7, stage: s.stage, seg: s.seg, el: +s.elapsed.toFixed(2) };
  });
  console.log('快进 ' + JSON.stringify(hit));

  // 真实点「暂停」（面板视角）
  console.log('暂停 ' + JSON.stringify(await clickBtn('stop')));
  const st = await pg.evaluate(() => {
    const fa = window.__twin.flowAction, s = fa.state();
    return { active: s.active, paused: s.paused, stage: s.stage, seg: s.seg, el: +s.elapsed.toFixed(2), heatZ: +fa.heat.position.z.toFixed(4) };
  });
  console.log('暂停状态 ' + JSON.stringify(st));
  await pg.screenshot({ path: path.join(ROOT, '_checks/_pa75_panel.png') });

  // 场景近景：散热器停在带面中途、夹爪定格在半空（多机位挑一张）
  const views = [
    ['a', [0.95, 2.32, 1.72], [0.92, 2.04, 0.34], 32],
    ['b', [1.30, 2.16, 1.42], [0.92, 2.03, 0.42], 30],
    ['c', [0.62, 2.30, 1.30], [0.92, 2.04, 0.42], 32],
    ['d', [1.52, 2.52, 0.98], [0.92, 2.03, 0.42], 28],
  ];
  for (const [k, p, t, f] of views) {
    await cam(p, t, f);
    await pg.screenshot({ path: path.join(ROOT, `_checks/_pa75_v${k}.png`) });
  }

  // 等 3 s 再拍一张，确认画面完全没变
  await wait(3000);
  await pg.screenshot({ path: path.join(ROOT, '_checks/_pa75_belt_after3s.png') });
  const st2 = await pg.evaluate(() => {
    const fa = window.__twin.flowAction, s = fa.state();
    return { paused: s.paused, seg: s.seg, el: +s.elapsed.toFixed(2), heatZ: +fa.heat.position.z.toFixed(4) };
  });
  console.log('3 s 后 ' + JSON.stringify(st2));

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})();
