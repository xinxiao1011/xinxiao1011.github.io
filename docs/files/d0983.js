/* 第 172 轮：把白爪按世界高度分层，看「竖板」与「横臂」各自在哪、相对盒面差多少 */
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
    const mm = x => +(x * 1000).toFixed(1);          // 世界米 → mm

    let body = null; fa.box.traverse(o => { if (o.isMesh && /盒体/.test(o.name) && !body) body = o; });
    const B = new T.Box3().setFromObject(body);

    const V = new T.Vector3(), W = new T.Vector3();
    const layers = [];
    for (const jp of v.unloadArm.jawParts) {
      const m = jp.m; m.updateMatrixWorld(true);
      const pos = m.geometry.attributes.position;
      // 每 5 mm 一层统计
      const bins = new Map();
      let ymin = 1e9, ymax = -1e9;
      for (let i = 0; i < pos.count; i++) {
        V.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        ymin = Math.min(ymin, V.y); ymax = Math.max(ymax, V.y);
      }
      for (let i = 0; i < pos.count; i++) {
        V.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const k = Math.floor((V.y - ymin) / 0.005);
        const b = bins.get(k) || { zmin: 1e9, zmax: -1e9, xmin: 1e9, xmax: -1e9, cnt: 0 };
        b.zmin = Math.min(b.zmin, V.z); b.zmax = Math.max(b.zmax, V.z);
        b.xmin = Math.min(b.xmin, V.x); b.xmax = Math.max(b.xmax, V.x);
        b.cnt++;
        bins.set(k, b);
      }
      const rows = [...bins.entries()].sort((a, b) => a[0] - b[0]).map(([k, b]) => ({
        y: mm(ymin + k * 0.005), cnt: b.cnt,
        x: [mm(b.xmin), mm(b.xmax)], z: [mm(b.zmin), mm(b.zmax)],
      }));
      // 局部轴在世界里的方向
      const q = m.getWorldQuaternion(new T.Quaternion());
      const ax = new T.Vector3(1, 0, 0).applyQuaternion(q), az = new T.Vector3(0, 0, 1).applyQuaternion(q);
      layers.push({ name: m.name, sign: jp.sign, y: [mm(ymin), mm(ymax)], rows,
        localXWorld: [+ax.x.toFixed(3), +ax.y.toFixed(3), +ax.z.toFixed(3)],
        localZWorld: [+az.x.toFixed(3), +az.y.toFixed(3), +az.z.toFixed(3)] });
    }
    return { seg: fa.seg, box: { x: [mm(B.min.x), mm(B.max.x)], y: [mm(B.min.y), mm(B.max.y)], z: [mm(B.min.z), mm(B.max.z)] }, layers };
  });
  console.log(JSON.stringify(out.box));
  for (const L of out.layers) {
    console.log('\n== ' + L.name + '  sign=' + L.sign + '  y=' + L.y + '  localX→' + L.localXWorld + '  localZ→' + L.localZWorld);
    for (const r of L.rows) console.log(` y=${r.y}  n=${r.cnt}  x=[${r.x}]  z=[${r.z}]`);
  }
  fs.writeFileSync(OUT + 'layers.json', JSON.stringify(out, null, 1));
  await b.close();
})();
