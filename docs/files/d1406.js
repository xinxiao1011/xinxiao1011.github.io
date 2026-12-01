/* 第 155 轮 g：打印两条传送带横截面轮廓（按 z 切片统计 x→y 上下界），确定带宽与带面高度 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 1200, height: 700 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 800));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const inv = rig ? rig.matrixWorld.clone().invert() : new T.Matrix4();
    const R = n => +n.toFixed(4);
    const res = {};
    const slice = (name, axis, from, to, binAxis, binSize, binFrom, binTo) => {
      const o = v.scene.getObjectByName(name);
      o.updateMatrixWorld(true);
      const m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const pos = o.geometry.attributes.position, n = pos.count;
      const p = new T.Vector3();
      const bins = new Map();
      for (let i = 0; i < n; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m);
        const s = p[axis];
        if (s < from || s > to) continue;
        const k = Math.round((p[binAxis] - binFrom) / binSize) * binSize + binFrom;
        let e = bins.get(+k.toFixed(4));
        if (!e) { e = { k: +k.toFixed(4), y0: 9, y1: -9, c: 0 }; bins.set(+k.toFixed(4), e); }
        e.y0 = Math.min(e.y0, p.y); e.y1 = Math.max(e.y1, p.y); e.c++;
      }
      return [...bins.values()].sort((a, b2) => a.k - b2.k)
        .map(e => ({ [binAxis]: R(e.k), y: [R(e.y0), R(e.y1)], n: e.c }));
    };
    // 台面04：带宽沿 x，长沿 z。取中段 z 0.5~1.0 切一刀
    res['a04_mid'] = slice('工作台_台面04', 'z', 0.55, 0.95, 'x', 0.01, 0.58, 1.25);
    res['a04_end'] = slice('工作台_台面04', 'z', -0.13, -0.05, 'x', 0.01, 0.58, 1.25);
    // 台面09：长沿 x，宽沿 z。取中段 x −1.0~0.2 切一刀
    res['b09_mid'] = slice('工作台_台面09', 'x', -1.0, 0.2, 'z', 0.005, 2.05, 2.30);
    res['b09_end'] = slice('工作台_台面09', 'x', -1.30, -1.25, 'z', 0.005, 2.05, 2.30);
    return res;
  });

  fs.writeFileSync('tools/qa/_scratch/probe155g.json', JSON.stringify(out, null, 1));
  for (const k of Object.keys(out)) {
    console.log('===', k);
    out[k].forEach(e => console.log(JSON.stringify(e)));
  }
  await b.close();
})();
