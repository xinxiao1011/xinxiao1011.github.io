/* 第 171 轮：盒盖世界高度剖面（每 0.5 mm 一层，看外檐/插口各在哪一层） */
const puppeteer = require('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('ERR ' + e.message));
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction;
    const orig = fa.update.bind(fa);
    fa.update = () => {};
    fa.trigger();
    let n = 0;
    while (n < 40000) { orig(0.0333); n++; if (fa.stage === 6 && fa.seg >= 12) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);
    const f = (x, n = 4) => +(+x).toFixed(n);
    const worldVerts = m => {
      m.updateMatrixWorld(true);
      const pa = m.geometry.attributes.position, p = new T.Vector3(), out = [];
      for (let i = 0; i < pa.count; i++) { p.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); out.push([p.x, p.y, p.z]); }
      return out;
    };
    const lid = fa.lid.children[0], box = fa.box.children[0];
    const lv = worldVerts(lid), bv = worldVerts(box);
    const prof = (arr, tag) => {
      const ys = [...new Set(arr.map(p => +p[1].toFixed(4)))].sort((a, b) => a - b);
      return ys.map(y => {
        const s = arr.filter(p => Math.abs(p[1] - y) < 5e-5);
        return `${tag} y=${y}  n=${s.length}  x[${f(Math.min(...s.map(p => p[0])) * 1000, 1)},${f(Math.max(...s.map(p => p[0])) * 1000, 1)}]  z[${f(Math.min(...s.map(p => p[2])) * 1000, 1)},${f(Math.max(...s.map(p => p[2])) * 1000, 1)}] 宽${f((Math.max(...s.map(p => p[0])) - Math.min(...s.map(p => p[0]))) * 1000, 1)}`;
      });
    };
    return {
      lid: prof(lv, '盖'), box: prof(bv, '盒'),
      lidTop: f(Math.max(...lv.map(p => p[1]))), lidBot: f(Math.min(...lv.map(p => p[1]))),
      boxTop: f(Math.max(...bv.map(p => p[1]))),
    };
  });
  console.log(out.lid.join('\n'));
  console.log('---');
  console.log(out.box.join('\n'));
  console.log('--- lidY', out.lidBot, out.lidTop, 'boxTop', out.boxTop);
  await b.close();
})();
