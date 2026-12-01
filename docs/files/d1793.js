// 流程六关键帧截图（快进到指定段后冻结、摆机位、出图）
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
const OUT = path.join(ROOT, '_checks');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await new Promise(r => server.listen(9279, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 900 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9279/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const seek = async (stage, seg, local) => {
    const st = await pg.evaluate((sg, sk, lc) => {
      const v = window.__twin, fa = v.flowAction;
      fa.reset(); fa.trigger();
      let g = 0;
      while (fa.active && g++ < 20000) {
        const s = fa.state();
        if (s.stage > sg || (s.stage === sg && s.seg > sk)) break;
        if (s.stage === sg && s.seg === sk && s.local >= lc) break;
        fa.update(0.02);
      }
      fa.active = false;                        // 冻结拍照
      const hp = fa.heat.position, gp = fa.gripPoint();
      return { stage: fa.stage, seg: fa.seg, elapsed: +fa.elapsed.toFixed(2),
        p: [+hp.x.toFixed(3), +hp.y.toFixed(3), +hp.z.toFixed(3)],
        g: [+gp.x.toFixed(3), +gp.y.toFixed(3), +gp.z.toFixed(3)] };
    }, stage, seg, local);
    await wait(200);
    return st;
  };

  const cam = async (pos, tgt, fov) => {
    await pg.evaluate((p, t, f) => {
      const v = window.__twin, c = v.camera;
      document.querySelectorAll('.overlay').forEach(e => e.remove());
      c.fov = f; c.updateProjectionMatrix();
      c.position.set(p[0], p[1], p[2]);
      v.controls.target.set(t[0], t[1], t[2]); v.controls.update();
      c.lookAt(t[0], t[1], t[2]); c.updateMatrixWorld(true);
    }, pos, tgt, fov);
    await wait(420);
  };
  const shot = async (name) => {
    await pg.screenshot({ path: path.join(OUT, name + '.png') });
    console.log('shot ' + name);
  };

  const aim = (st, dx, dy, dz, fov, tg) => {
    const t = tg || [st.p[0], st.p[1] + 0.03, st.p[2]];
    return cam([t[0] + dx, t[1] + dy, t[2] + dz], t, fov);
  };

  // ① 夹住散热器（盖子台）
  let st = await seek(5, 6, 0.55);
  console.log('①', JSON.stringify(st));
  await aim(st, 0.42, 0.26, 0.40, 26);
  await shot('_f6_01_grip');
  await aim(st, 0.26, 0.10, 0.24, 18);
  await shot('_f6_01_grip_close');

  // ② 跨过空盒搬去加热台
  st = await seek(5, 7, 0.35);
  console.log('②', JSON.stringify(st));
  await aim(st, 0.50, 0.30, 0.62, 32);
  await shot('_f6_02_carry');

  // ③ 落在加热台 + 加热中
  st = await seek(5, 11, 0.35);
  console.log('③', JSON.stringify(st));
  await aim(st, 0.50, 0.34, 0.60, 30);
  await shot('_f6_03_heat');
  await aim(st, 0.30, 0.14, 0.30, 18);
  await shot('_f6_03_heat_close');

  // ④ 加热完成夹起
  st = await seek(5, 13, 0.6);
  console.log('④', JSON.stringify(st));
  await aim(st, 0.46, 0.30, 0.56, 30);
  await shot('_f6_04_heat_done');

  // ⑤ 放到台面01
  st = await seek(5, 16, 0.8);
  console.log('⑤', JSON.stringify(st));
  await aim(st, 0.42, 0.26, 0.44, 26);
  await shot('_f6_05_tab');
  await aim(st, 0.24, 0.10, 0.26, 17);
  await shot('_f6_05_tab_close');

  // ⑥ 台面静置（等待 10 秒中）
  st = await seek(5, 18, 0.5);
  console.log('⑥', JSON.stringify(st));
  await aim(st, 0.42, 0.26, 0.44, 26);
  await shot('_f6_06_wait');

  // ⑦ 抬升横移去盒子
  st = await seek(5, 22, 0.35);
  console.log('⑦', JSON.stringify(st));
  await aim(st, 0.52, 0.34, 0.62, 32);
  await shot('_f6_07_to_box');

  // ⑧ 送到盒口 + 落入盒中
  st = await seek(5, 23, 0.8);
  console.log('⑧', JSON.stringify(st));
  await aim(st, 0.34, 0.16, 0.34, 20);
  await shot('_f6_08_box_mouth');
  st = await seek(5, 26, 0.2);
  console.log('⑨', JSON.stringify(st));
  await aim(st, 0.34, 0.16, 0.34, 20, [0.4165, 2.06, 0.1233]);
  await shot('_f6_09_in_box');
  await cam([0.4165 + 0.02, 2.62, 0.1233 + 0.30], [0.4165, 2.03, 0.1233], 22);
  await shot('_f6_09_in_box_top');

  // ⑩ 全部跑完（终态 + 面板）
  st = await pg.evaluate(() => {
    const v = window.__twin, fa = v.flowAction;
    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && g++ < 20000) fa.update(0.02);
    return { stage: fa.stage, seg: fa.seg, elapsed: +fa.elapsed.toFixed(2), active: fa.active, cycles: fa.cycleCount };
  });
  console.log('⑩', JSON.stringify(st));
  await wait(300);
  await cam([0.42, 2.72, 1.45], [-0.10, 1.95, 0.20], 40);
  await shot('_f6_10_done_wide');
  // HMI 面板正面（斜面法线方向）
  await cam([2.35, 2.55, -2.03], [1.168, 2.056, -2.029], 30);
  await shot('_f6_11_hmi');

  console.log('pageerror: ' + (errs.length ? errs.join(' | ') : '无'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
