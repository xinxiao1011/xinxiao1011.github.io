// 流程二 27 段取证（板外换装 + 全程不穿台板）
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
  await new Promise(r => server.listen(9297, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1300, height: 850 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9297/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 1000));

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
    await new Promise(r => setTimeout(r, 220));
  };
  const jump = (stage, seg, frac) => pg.evaluate(({ stage, seg, frac }) => {
    const fa = window.__twin.flowAction;
    if (fa.active) fa.stop();
    fa.trigger();
    let g = 0;
    while (fa.active && g < 20000) {
      if (fa.stage === stage && fa.seg === seg) break;
      if (fa.stage > stage) break;
      fa.update(0.02); g++;
    }
    if (frac && fa.active) fa.update(fa.state().segDur * frac);
    const st = fa.state();
    fa.active = false;          // 在同一个 evaluate 内冻结
    return st;
  }, { stage, seg, frac });
  const shot = async (name) => {
    const st = await pg.evaluate(() => {
      const fa = window.__twin.flowAction, s = fa.state();
      const T = window.__THREE;
      const vac = new T.Box3().setFromObject(fa.vac);
      const out = `${s.stage}/${s.seg} vacY=${vac.min.y.toFixed(3)}~${vac.max.y.toFixed(3)}`;
      fa.active = false;      // 冻结，避免截图等待期间继续推进
      return out;
    });
    console.log('  ' + name + '  ' + st);
    await pg.screenshot({ path: ROOT + '/_p2d_' + name + '.png' });
  };

  await pg.evaluate(() => { const v = window.__twin; v.labelsVisible = false; if (v.labelLayer) v.labelLayer.style.display = 'none'; });

  // 板外对准 → 伸入板下 → 退出
  await camSet([-0.443, 1.95, 1.02], 0.72, [-1.19, 2.36, 1.92]);
  await jump(1, 2); await shot('01_out');
  await jump(1, 3); await shot('02_in');
  await jump(1, 4); await shot('03_picked');

  // 取盒盖
  await camSet([0.416, 2.16, 0.123], 0.62, [0.99, 2.66, 0.79]);
  await jump(1, 6);
  await shot('04_lidgrip');

  // 放盒盖（中间格）
  await camSet([0.44, 2.08, -0.09], 0.62, [1.08, 2.56, 0.70]);
  await jump(1, 9);
  await shot('05_lidseat');

  // 取芯片
  await camSet([-0.06, 2.44, -1.99], 0.60, [0.70, 2.93, -1.10]);
  await jump(1, 12);
  await shot('06_chipgrip');

  // 传送带识别
  await camSet([0.96, 2.10, 0.77], 0.66, [0.14, 2.66, 1.68]);
  await jump(1, 17);
  await shot('07_scan');

  // 放芯片（最左格）
  await camSet([0.50, 2.06, -0.10], 0.62, [1.10, 2.54, 0.66]);
  await jump(1, 21);
  await shot('08_chipseat');

  // 完成
  await camSet([0.36, 2.10, -0.20], 1.05, [1.34, 2.72, 0.92]);
  await jump(1, 26);
  await shot('09_done');

  const geo = await pg.evaluate(() => {
    const v = window.__twin, THREE = window.__THREE, fa = v.flowAction, L = [];
    v.scene.updateMatrixWorld(true);
    const f = x => (+x).toFixed(4);
    const bx = o => { const b = new THREE.Box3().setFromObject(o); return '[' + f(b.min.y) + '~' + f(b.max.y) + ']'; };
    const st = fa.state();
    L.push('stage=' + st.stage + ' seg=' + st.seg + ' active=' + st.active + ' cycles=' + st.cycles);
    L.push('box  ' + bx(fa.box) + ' kids=' + fa.box.children.length);
    L.push('lid  ' + bx(fa.lid) + ' x=' + f(fa.lid.position.x) + ' z=' + f(fa.lid.position.z));
    L.push('chip ' + bx(fa.chip) + ' x=' + f(fa.chip.position.x) + ' z=' + f(fa.chip.position.z));
    L.push('vac  ' + bx(fa.vac) + ' pos=' + fa.vac.position.toArray().map(f));
    L.push('tool ' + bx(fa.tool));
    return L.join('\n');
  });
  console.log(geo);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
