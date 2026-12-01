/* 第 172 轮：白爪竖板剖面（1 mm 分层，看侧面形状 / 有没有内勾唇） */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = 'tools/qa/_scratch/round172/';
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 900000 });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1200);
  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    v.toggleLabels(false);
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 60000) { orig(0.0333); n++; if (fa.stage === 8 && fa.seg >= 5) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);
    const mm = x => +(x * 1000).toFixed(1);
    let body = null; fa.box.traverse(o => { if (o.isMesh && /盒体/.test(o.name) && !body) body = o; });
    const B = new T.Box3().setFromObject(body);
    const V = new T.Vector3();
    const res = [];
    for (const jp of v.unloadArm.jawParts) {
      const m = jp.m; m.updateMatrixWorld(true);
      const pos = m.geometry.attributes.position;
      const b1 = new T.Box3().setFromObject(m);
      const bins = new Map();
      for (let i = 0; i < pos.count; i++) {
        V.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const k = Math.floor((V.y - b1.min.y) * 1000);   // 1 mm 一层
        const b = bins.get(k) || { zmin: 1e9, zmax: -1e9, xmin: 1e9, xmax: -1e9, n: 0 };
        b.zmin = Math.min(b.zmin, V.z); b.zmax = Math.max(b.zmax, V.z);
        b.xmin = Math.min(b.xmin, V.x); b.xmax = Math.max(b.xmax, V.x);
        b.n++; bins.set(k, b);
      }
      res.push({ name: m.name, sign: jp.sign, y0: mm(b1.min.y),
        rows: [...bins.entries()].sort((a, c) => a[0] - c[0]).map(([k, b]) => [mm(b1.min.y + k / 1000), b.n, mm(b.zmin), mm(b.zmax), mm(b.xmin), mm(b.xmax)]) });
    }
    return { box: { y: [mm(B.min.y), mm(B.max.y)], z: [mm(B.min.z), mm(B.max.z)], x: [mm(B.min.x), mm(B.max.x)] }, res };
  });
  console.log('BOX', JSON.stringify(out.box));
  for (const j of out.res) {
    console.log('\n== ' + j.name + ' sign=' + j.sign);
    for (const r of j.rows) console.log(`y=${r[0]} n=${r[1]} z=[${r[2]},${r[3]}] x=[${r[4]},${r[5]}]`);
  }
  await b.close();
})();
