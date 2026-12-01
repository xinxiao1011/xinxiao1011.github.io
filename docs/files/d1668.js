/* 第 173 轮：流程九放手 + 流程十全程，逐帧量「盒底 vs 正下方承托面」的间隙（穿模/悬空） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round173/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 800, height: 600 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1200);
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    // 承托面：带二黑胶带 + 成品桥1
    const targets = [];
    v.scene.traverse(o => { if (o.isMesh && (/BLT_运输带_传送带二/.test(o.name) || o.name === '工作台_工装37')) targets.push(o); });
    const rc = new T.Raycaster(); const down = new T.Vector3(0, -1, 0); const p = new T.Vector3();
    const sample = () => {
      const bb = new T.Box3().setFromObject(fa.box);
      p.set((bb.min.x + bb.max.x) / 2, 3.0, (bb.min.z + bb.max.z) / 2);
      rc.set(p, down); rc.far = 3;
      const h = rc.intersectObjects(targets, true).filter(x => x.object.visible)[0];
      return { bot: bb.min.y, top: h ? h.point.y : null, name: h ? h.object.name : null };
    };
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 9) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);
    const rows = [];
    while (n < 90000) {
      orig(0.0333); n++;
      if (fa.stage > 9) break;
      v.scene.updateMatrixWorld(true);
      const s = sample();
      if (s.top === null) continue;
      rows.push({ st: fa.stage, seg: fa.seg, t: +fa.elapsed.toFixed(2), gap: +((s.bot - s.top) * 1000).toFixed(2), name: s.name });
    }
    // 按段汇总
    const agg = new Map();
    for (const r of rows) {
      const k = 'S' + (r.st + 1) + ' seg' + r.seg;
      const o = agg.get(k) || { k, n: 0, min: 1e9, max: -1e9 };
      o.n++; o.min = Math.min(o.min, r.gap); o.max = Math.max(o.max, r.gap);
      agg.set(k, o);
    }
    return { frames: rows.length, rows: rows.filter(r => r.gap < -0.3).slice(0, 20),
      agg: [...agg.values()].map(o => `${o.k}  n=${o.n}  gap ${o.min} … ${o.max} mm`) };
  });
  console.log('frames=' + out.frames);
  for (const a of out.agg) console.log(a);
  console.log('--- 负间隙(啃面)帧：' + out.rows.length);
  for (const r of out.rows) console.log(JSON.stringify(r));
  await b.close();
})();
