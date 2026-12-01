/* 第 171 轮：扣盖/松真空瞬间有没有位置突跳（盖的位移 vs 吸盘面位移） */
const puppeteer = require('puppeteer-core');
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
    const orig = fa.update.bind(fa); fa.update = () => {};
    fa.trigger();
    let n = 0, prev = null, prevV = null, worst = 0, worstInfo = '', rows = [];
    while (n < 40000) {
      orig(0.0333); n++;
      if (fa.stage > 6) break;
      if (fa.stage !== 6) continue;
      const lp = fa.lid.position.clone();
      const vp = fa.vacPoint();            // 吸盘面（世界）
      if (prev && fa.seg >= 6 && fa.seg <= 12) {
        const dl = lp.distanceTo(prev);
        const dv = vp.distanceTo(prevV);
        const d = Math.abs(dl - dv);
        if (d > worst) { worst = d; worstInfo = `seg${fa.seg} t=${fa.elapsed.toFixed(2)} Δlid=${(dl * 1000).toFixed(1)}mm Δvac=${(dv * 1000).toFixed(1)}mm`; }
        if (d > 0.002) rows.push(`seg${fa.seg} t=${fa.elapsed.toFixed(2)} Δ盖=${(dl * 1000).toFixed(2)} Δ吸盘=${(dv * 1000).toFixed(2)}`);
      }
      prev = lp; prevV = vp;
    }
    return { worstMm: +(worst * 1000).toFixed(2), worstInfo, rows: rows.slice(0, 12), n };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
