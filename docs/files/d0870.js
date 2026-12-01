// 流程八真实点击验证：启动 / 运行中暂停（原地冻结）/ 继续跑完第八段 / 复位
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
  await new Promise(r => server.listen(9315, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9315/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  // 快进到流程八搬运段（seg 8）中途，盒子已被夹起在空中
  const pre = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 40000) {
      const s = fa.state();
      if (s.stage === 7 && s.seg === 8 && s.local > 0.55) break;
      fa.update(0.02);
    }
    return {
      stage: fa.stage, seg: fa.seg, elapsed: +fa.elapsed.toFixed(2),
      box: [+fa.box.position.x.toFixed(4), +fa.box.position.y.toFixed(4), +fa.box.position.z.toFixed(4)],
      lid: [+fa.lid.position.x.toFixed(4), +fa.lid.position.y.toFixed(4), +fa.lid.position.z.toFixed(4)],
      heldBox8: fa.heldBox8
    };
  });
  console.log('快进到 ' + JSON.stringify(pre));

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

  const snap = async tag => {
    const s = await pg.evaluate(() => {
      const fa = window.__twin.flowAction, st = fa.state(), T = window.__THREE;
      const j6 = fa.rigs.J6.getWorldPosition(new T.Vector3());
      return {
        active: st.active, paused: st.paused, stage: st.stage, seg: st.seg,
        elapsed: +st.elapsed.toFixed(3),
        j6: [+j6.x.toFixed(4), +j6.y.toFixed(4), +j6.z.toFixed(4)],
        box: [+fa.box.position.x.toFixed(5), +fa.box.position.y.toFixed(5), +fa.box.position.z.toFixed(5)],
        lid: [+fa.lid.position.x.toFixed(5), +fa.lid.position.y.toFixed(5), +fa.lid.position.z.toFixed(5)],
        heat: [+fa.heat.position.x.toFixed(5), +fa.heat.position.y.toFixed(5), +fa.heat.position.z.toFixed(5)],
        heldBox8: fa.heldBox8,
        panel: (document.querySelector('.hmi-title, .hmi-state') || {}).innerText || ''
      };
    });
    console.log(`${tag}: ${JSON.stringify(s)}`);
    return s;
  };

  // ① 启动
  await pg.mouse.click(btns.start.x, btns.start.y);
  await wait(1200);
  const a1 = await snap('① 点启动 1.2s 后');

  // ② 暂停
  await pg.mouse.click(btns.stop.x, btns.stop.y);
  await wait(300);
  const a2 = await snap('② 点暂停 0.3s 后');
  await pg.screenshot({ path: path.join(OUT, '_f8_live_01_pause.png') });
  await wait(3500);
  const a3 = await snap('③ 暂停 3.5s 后（应完全不变）');

  // ④ 继续
  await pg.mouse.click(btns.start.x, btns.start.y);
  await wait(2500);
  const a4 = await snap('④ 再点启动 2.5s 后');

  // ⑤ 跑完
  await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    let g = 0; while (fa.active && g++ < 6000) fa.update(0.02);
  });
  await wait(700);
  const a5 = await snap('⑤ 跑完后');
  await pg.screenshot({ path: path.join(OUT, '_f8_live_02_done.png') });

  // ⑥ 复位
  await pg.mouse.click(btns.reset.x, btns.reset.y);
  await wait(900);
  const a6 = await snap('⑥ 点复位 0.9s 后');

  const jdg = {
    启动后运行: a1.active === true && a1.paused === false,
    暂停后冻结: a2.paused === true
      && Math.abs(a3.elapsed - a2.elapsed) < 0.05
      && a3.j6.join() === a2.j6.join()
      && a3.box.join() === a2.box.join()
      && a3.lid.join() === a2.lid.join()
      && a3.heat.join() === a2.heat.join(),
    继续后可跑: a4.active === true && a4.elapsed > a2.elapsed,
    八段跑完: a5.active === false && a5.heldBox8 === false,
    盒落在带面: Math.abs(a5.box[1] - 2.0673) < 0.001 && Math.abs(a5.box[0] - 0.961) < 0.001,
    复位成功: a6.active === false && a6.elapsed === 0,
  };
  console.log('判定 ' + JSON.stringify(jdg, null, 1));
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
