// 真实点击验证：启动 / 暂停（原地冻结）/ 继续 / 复位，并抓一张「流程六运行中」的 HMI 面板
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { s.writeHead(404); return s.end('nf'); } s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const OUT = path.join(ROOT, '_checks');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9281, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9281/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  // 面向 HMI 斜面，并返回三个按钮的屏幕坐标
  const btns = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE;
    const c = v.hmiPanel.position.clone();
    v.camera.fov = 30; v.camera.updateProjectionMatrix();
    v.camera.position.set(2.35, 2.55, -2.03);
    v.controls.target.copy(c); v.controls.update();
    v.camera.lookAt(c); v.camera.updateMatrixWorld(true);
    const r = v.renderer.domElement.getBoundingClientRect();
    const out = {};
    for (const btn of v._hmiBtns) {
      const p = btn.getWorldPosition(new THREE.Vector3()).project(v.camera);
      out[btn.userData.hmiBtn] = { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height };
    }
    return out;
  });
  console.log('按钮坐标 ' + JSON.stringify(btns));
  await wait(600);

  const snap = async (tag) => {
    const s = await pg.evaluate(() => {
      const fa = window.__twin.flowAction;
      const st = fa.state();
      const j6 = fa.rigs.J6.getWorldPosition(new window.__THREE.Vector3());
      return { active: st.active, paused: st.paused, stage: st.stage, seg: st.seg, elapsed: +st.elapsed.toFixed(2),
        j6: [+j6.x.toFixed(4), +j6.y.toFixed(4), +j6.z.toFixed(4)],
        toast: (document.querySelector('.action-toast') || {}).innerText || '' };
    });
    console.log(`${tag}: ${JSON.stringify(s)}`);
    return s;
  };

  await pg.mouse.click(btns.start.x, btns.start.y);
  await wait(2500);
  const s1 = await snap('点击启动 2.5s 后');
  await pg.screenshot({ path: path.join(OUT, '_f6_live_01_start.png') });

  await pg.mouse.click(btns.stop.x, btns.stop.y);
  await wait(300);
  const s2 = await snap('点击暂停 0.3s 后');
  await pg.screenshot({ path: path.join(OUT, '_f6_live_02_pause.png') });
  await wait(3000);
  const s3 = await snap('暂停保持 3s 后');

  await pg.mouse.click(btns.start.x, btns.start.y);
  await wait(2500);
  const s4 = await snap('再点启动 2.5s 后');

  await pg.mouse.click(btns.reset.x, btns.reset.y);
  await wait(800);
  const s5 = await snap('点击复位 0.8s 后');
  await pg.screenshot({ path: path.join(OUT, '_f6_live_03_reset.png') });

  // 流程六运行中的面板：快进到 stage5 seg11，再抓面板与点击区
  const st6 = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 20000) {
      const s = fa.state();
      if (s.stage === 5 && s.seg === 11 && s.local > 0.5) break;
      fa.update(0.02);
    }
    fa.active = false;
    return { stage: fa.stage, seg: fa.seg, label: fa.state().stageName, elapsed: +fa.elapsed.toFixed(2) };
  });
  console.log('快进到 ' + JSON.stringify(st6));
  await wait(300);
  // 面板近景
  await pg.evaluate(() => {
    const v = window.__twin, c = v.hmiPanel.position.clone();
    v.camera.fov = 26; v.camera.updateProjectionMatrix();
    v.camera.position.set(2.30, 2.52, -2.03);
    v.controls.target.copy(c); v.controls.update();
    v.camera.lookAt(c); v.camera.updateMatrixWorld(true);
  });
  await wait(500);
  await pg.screenshot({ path: path.join(OUT, '_f6_live_04_panel_flow6.png') });

  const jdg = {
    启动后运行: s1.active === true && s1.paused === false,
    暂停后冻结: s2.paused === true && Math.abs(s3.elapsed - s2.elapsed) < 0.05 && s3.j6.join() === s2.j6.join(),
    继续后可跑: s4.active === true && s4.elapsed > s2.elapsed,
    复位成功: s5.active === false && s5.paused === false && s5.elapsed === 0,
  };
  console.log('判定 ' + JSON.stringify(jdg));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
