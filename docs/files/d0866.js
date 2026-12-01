// 真实点击 HMI「启动」按钮 → 按真实时间跑完四段 → 面板状态/复位核验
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
const log = m => console.log('[' + new Date().toISOString().slice(11, 19) + '] ' + m);
(async () => {
  await new Promise(r => server.listen(9247, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox', '--window-size=1500,960']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1500, height: 940 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9247/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1600);

  // 1) 算「启动」按钮在屏幕上的坐标
  const pt = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, cam = v.camera;
    const btn = (v._hmiBtns || []).find(x => x.userData.hmiBtn === 'start') || (v._hmiBtns || [])[0];
    if (!btn) return null;
    btn.updateWorldMatrix(true, false);
    const p = new T.Vector3(); btn.getWorldPosition(p);
    const r = v.renderer.domElement.getBoundingClientRect();
    p.project(cam);
    return { x: (p.x * 0.5 + 0.5) * r.width + r.left, y: (-p.y * 0.5 + 0.5) * r.height + r.top, ndcZ: +p.z.toFixed(3) };
  });
  log('启动按钮屏幕坐标 ' + JSON.stringify(pt));
  if (!pt) { console.log('未找到 hmi 按钮'); process.exit(2); }

  // 2) 先把镜头对准面板拍一张（确认按钮位置）——拍完恢复默认视角
  const camSave = await pg.evaluate(() => {
    const v = window.__twin, c = v.camera;
    const s = { p: c.position.toArray(), t: v.controls.target.toArray(), f: c.fov };
    c.position.set(2.55, 2.35, -0.75); v.controls.target.set(1.168, 2.056, -2.029);
    v.controls.update(); c.lookAt(1.168, 2.056, -2.029); c.updateMatrixWorld(true);
    return s;
  });
  await wait(500);
  await pg.screenshot({ path: ROOT + '/_f4_live_00_panel.png' });

  // 3) 恢复默认视角后真实点击
  await pg.evaluate(s => {
    const v = window.__twin, c = v.camera;
    c.position.fromArray(s.p); c.fov = s.f; c.updateProjectionMatrix();
    v.controls.target.fromArray(s.t); v.controls.update(); c.lookAt(s.t[0], s.t[1], s.t[2]); c.updateMatrixWorld(true);
  }, camSave);
  await wait(400);

  // 重新取一次坐标（视角恢复后）
  const pt2 = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, cam = v.camera;
    const btn = (v._hmiBtns || []).find(x => x.userData.hmiBtn === 'start');
    btn.updateWorldMatrix(true, false);
    const p = new T.Vector3(); btn.getWorldPosition(p);
    const r = v.renderer.domElement.getBoundingClientRect();
    p.project(cam);
    return { x: (p.x * 0.5 + 0.5) * r.width + r.left, y: (-p.y * 0.5 + 0.5) * r.height + r.top };
  });
  log('恢复视角后按钮坐标 ' + JSON.stringify(pt2));
  await pg.mouse.move(pt2.x, pt2.y);
  await wait(120);
  await pg.mouse.down();
  await wait(60);
  await pg.mouse.up();

  const started = await pg.evaluate(() => {
    const fa = window.__twin.flowAction;
    return { active: fa.active, stage: fa.stage, seg: fa.seg };
  });
  log('点击后状态 ' + JSON.stringify(started));
  if (!started.active) { console.log('!! 真实点击未触发流程（射线可能被遮挡）'); }
  await wait(900);
  await pg.screenshot({ path: ROOT + '/_f4_live_01_start.png' });

  // 4) 真实时间跑完（不注入 update），每 5 s 记录一次
  const t0 = Date.now();
  let lastKey = '', lastStage = -1;
  while (Date.now() - t0 < 200000) {
    const st = await pg.evaluate(() => {
      const fa = window.__twin.flowAction, v = window.__twin;
      return {
        active: fa.active, stage: fa.stage, seg: fa.seg, elapsed: +fa.elapsed.toFixed(2),
        cycles: fa.cycles, held: !!fa.heldHeat, fitted: !!fa.heatFitted,
        hp: fa.heat.position.toArray().map(n => +n.toFixed(3)),
        belt: +v.belt.speed.toFixed(3)
      };
    });
    const key = st.stage + '/' + st.seg;
    if (key !== lastKey) {
      log(`stage=${st.stage} seg=${st.seg} t=${st.elapsed}s held=${st.held} heat=${JSON.stringify(st.hp)} belt=${st.belt}`);
      lastKey = key;
      // 每进入新流程拍一张全景（复核四段衔接）
      if (st.stage !== lastStage && st.stage >= 0) {
        lastStage = st.stage;
        await pg.screenshot({ path: ROOT + '/_f4_live_s' + st.stage + '.png' });
      }
    }
    if (!st.active) { log('流程结束 elapsed=' + st.elapsed + 's cycles=' + st.cycles); break; }
    await wait(4000);
  }
  await wait(1500);
  const fin = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.scene.updateMatrixWorld(true);
    const hb = new T.Box3().setFromObject(fa.heat);
    const tb = new T.Box3().setFromObject(fa.tool);
    return {
      active: fa.active, stage: fa.stage, cycles: fa.cycles, elapsed: +fa.elapsed.toFixed(2),
      heat: { pos: fa.heat.position.toArray().map(n => +n.toFixed(4)), bbY: [+hb.min.y.toFixed(4), +hb.max.y.toFixed(4)] },
      toolY: [+tb.min.y.toFixed(4), +tb.max.y.toFixed(4)],
      belt: { paused: v.belt.paused, speed: +v.belt.speed.toFixed(3) },
      stageName: v.constructor.name
    };
  });
  log('最终 ' + JSON.stringify(fin));
  await pg.screenshot({ path: ROOT + '/_f4_live_05_done.png' });

  // 5) 点「复位」→ 核验件回原处、夹爪回末端放置台
  const ptR = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, cam = v.camera;
    const btn = (v._hmiBtns || []).find(x => x.userData.hmiBtn === 'reset');
    btn.updateWorldMatrix(true, false);
    const p = new T.Vector3(); btn.getWorldPosition(p);
    const r = v.renderer.domElement.getBoundingClientRect();
    p.project(cam);
    return { x: (p.x * 0.5 + 0.5) * r.width + r.left, y: (-p.y * 0.5 + 0.5) * r.height + r.top };
  });
  await pg.mouse.move(ptR.x, ptR.y); await wait(100); await pg.mouse.down(); await wait(50); await pg.mouse.up();
  await wait(900);
  const rs = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.scene.updateMatrixWorld(true);
    const hb = new T.Box3().setFromObject(fa.heatSink);
    return {
      active: fa.active, stage: fa.stage,
      heatHome: fa.heat.position.toArray().map(n => +n.toFixed(4)),
      sinkBB: { min: [hb.min.x, hb.min.y, hb.min.z].map(n => +n.toFixed(4)), max: [hb.max.x, hb.max.y, hb.max.z].map(n => +n.toFixed(4)) },
      jet: fa.jet ? fa.jet.visible : null, held: !!fa.heldHeat, fitted: !!fa.heatFitted,
      toolParent: fa.tool && fa.tool.parent ? fa.tool.parent.name : null,
      belt: +v.belt.speed.toFixed(3)
    };
  });
  log('复位后 ' + JSON.stringify(rs));
  await pg.screenshot({ path: ROOT + '/_f4_live_06_reset.png' });
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
