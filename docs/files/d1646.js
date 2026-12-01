// 流程一 + 流程二 全流程取证：快进到指定 (stage, seg)，截图 + 关键几何检查
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9292, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 850 });
  const errs = [];
  pg.on('pageerror', e => { errs.push(e.message); console.log('[pageerror] ' + e.message); });
  pg.on('console', m => { if (m.type() === 'error') console.log('[console] ' + m.text()); });
  console.log('step: goto');
  await pg.goto('http://127.0.0.1:9292/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  console.log('step: ready');
  await new Promise(r => setTimeout(r, 1200));

  await pg.evaluate(() => {
    const v = window.__twin;
    v.labelsVisible = false;
    if (v.labelLayer) v.labelLayer.style.display = 'none';
  });

  const camSet = async (tgt, h, pos) => {
    await pg.evaluate(({ tgt, h, pos }) => {
      const v = window.__twin, cam = v.camera;
      const d = Math.hypot(pos[0] - tgt[0], pos[1] - tgt[1], pos[2] - tgt[2]);
      cam.fov = 2 * Math.atan((h / 2) / d) * 180 / Math.PI;
      cam.updateProjectionMatrix();
      cam.position.set(pos[0], pos[1], pos[2]);
      v.controls.target.set(tgt[0], tgt[1], tgt[2]);
      v.controls.update();
      cam.lookAt(tgt[0], tgt[1], tgt[2]);
    }, { tgt, h, pos });
    await new Promise(r => setTimeout(r, 260));
  };

  const jump = async (stage, seg, frac) => (console.log('  jump ' + stage + '/' + seg), pg.evaluate(({ stage, seg, frac }) => {
    const fa = window.__twin.flowAction;
    if (!fa.active) fa.trigger();
    let guard = 0;
    while (fa.active && guard < 20000) {
      fa.update(0.05); guard++;
      if (fa.stage === stage && fa.seg === seg) break;
      if (fa.stage > stage) break;
    }
    if (frac) {
      const s2 = window.__twin.flowAction;
      const dur = (s2.stage === 0 ? [1.6, 0.9, 0.8, 1.8, 0.8, 0.8, 1.8, 0.8, 0.6, 1.6, 0.8, 0.8, 1.8, 0.8, 0.8, 1.8, 0.9, 1.7]
        : [1.5, 0.9, 0.8, 1.8, 0.9, 0.8, 1.6, 0.9, 0.7, 1.9, 1.0, 0.8, 1.9, 1.0, 0.7, 1.6, 0.9, 0.8, 1.7, 0.9, 0.7, 1.8, 0.9, 1.7])[s2.seg];
      s2.update(dur * frac);
    }
    return { stage: fa.stage, seg: fa.seg, active: fa.active, guard };
  }, { stage, seg, frac }));

  const shot = async (name) => {
    const info = await pg.evaluate(() => {
      const v = window.__twin, c = v.camera;
      return 'cam=' + c.position.toArray().map(x => x.toFixed(2)) + ' fov=' + c.fov.toFixed(1) +
        ' tgt=' + v.controls.target.toArray().map(x => x.toFixed(2)) + ' d=' + c.position.distanceTo(v.controls.target).toFixed(2);
    });
    console.log('  shot ' + name + ' ' + info);
    await pg.screenshot({ path: ROOT + '/_p2_' + name + '.png' });
  };

  // 静止态近景：末端放置台腹下（夹爪 + 吸盘）
  console.log('step: idle cam');
  await camSet([-0.40, 1.95, 0.90], 0.75, [-1.10, 2.42, 1.90]);
  await shot('00_idle');

  // 流程二取吸盘
  await camSet([-0.40, 1.98, 0.90], 0.85, [-1.10, 2.45, 1.95]);
  await jump(1, 1, 0.8);
  await shot('01_vacgrip');

  await camSet([-0.35, 2.10, 0.85], 0.95, [-1.05, 2.55, 1.85]);
  await jump(1, 2, 0.9);
  await shot('02_vacmounted');

  // 吸盒盖
  await camSet([0.416, 2.16, 0.123], 0.72, [1.02, 2.72, 0.86]);
  await jump(1, 4, 0.9);
  await shot('03_lidgrip');

  // 放盒盖到盖子台中间格
  await camSet([0.43, 2.10, -0.10], 0.80, [1.10, 2.66, 0.62]);
  await jump(1, 7, 0.9);
  await shot('04_lidseat');

  // 吸芯片
  await camSet([-0.06, 2.45, -1.98], 0.72, [0.74, 2.98, -1.05]);
  await jump(1, 10, 0.9);
  await shot('05_chipgrip');

  // 芯片在传送带 + 识别
  await camSet([0.96, 2.10, 0.76], 0.80, [0.10, 2.72, 1.72]);
  await jump(1, 15, 0.5);
  await shot('06_beltscan');

  // 放芯片到盖子台最左格
  await camSet([0.50, 2.08, -0.12], 0.80, [1.16, 2.64, 0.60]);
  await jump(1, 19, 0.9);
  await shot('07_chipseat');

  // 全部完成
  await camSet([0.30, 2.10, -0.30], 1.60, [1.55, 3.05, 1.15]);
  await jump(1, 23, 1.0);
  await shot('08_done');

  // 最终几何检查
  const geo = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, fa = v.flowAction, L = [];
    v.scene.updateMatrixWorld(true);
    const f = x => (+x).toFixed(4);
    const box = o => { const b = new THREE.Box3().setFromObject(o); return '[' + f(b.min.x) + ',' + f(b.min.y) + ',' + f(b.min.z) + ']~[' + f(b.max.x) + ',' + f(b.max.y) + ',' + f(b.max.z) + ']'; };
    L.push('stage=' + fa.stage + ' seg=' + fa.seg + ' active=' + fa.active);
    L.push('FLOW_BOX   ' + box(fa.box) + '  pos=' + fa.box.position.toArray().map(f));
    L.push('FLOW_LID   ' + box(fa.lid) + '  pos=' + fa.lid.position.toArray().map(f));
    L.push('FLOW_CHIP  ' + box(fa.chip) + '  pos=' + fa.chip.position.toArray().map(f));
    L.push('FLOW_VAC   ' + box(fa.vac) + '  pos=' + fa.vac.position.toArray().map(f));
    L.push('FLOW_TOOL  ' + box(fa.tool) + '  pos=' + fa.tool.position.toArray().map(f));
    L.push('lidChildren=' + fa.lid.children.length + ' chipChildren=' + fa.chip.children.length +
      ' toolHeld=' + fa.toolHeld + ' vacHeld=' + fa.vacHeld);
    // 盒盖是否在中间格（x 0.414, z -0.122，底面 2.0100）
    const lb = new THREE.Box3().setFromObject(fa.lid);
    L.push('盒盖底面 y=' + f(lb.min.y) + '（目标 2.0100）; 中心 x=' + f((lb.min.x + lb.max.x) / 2) + ' z=' + f((lb.min.z + lb.max.z) / 2) + '（目标 0.414 / -0.122）');
    const cb = new THREE.Box3().setFromObject(fa.chip);
    L.push('芯片底面 y=' + f(cb.min.y) + '（目标 2.0100）; 中心 x=' + f((cb.min.x + cb.max.x) / 2) + ' z=' + f((cb.min.z + cb.max.z) / 2) + '（目标 0.533 / -0.122）');
    L.push('盒子底面 y=' + f(new THREE.Box3().setFromObject(fa.box).min.y) + '（目标 2.0100）');
    return L.join('\n');
  });
  console.log(geo);
  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
