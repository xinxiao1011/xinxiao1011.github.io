/* 第 171 轮：盒盖/盒体截面分层测量（找盖沿与插口的真实关系） */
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

    // 以「盒盖自身局部坐标」量：把世界顶点换回 mesh 局部
    const lidMesh = fa.lid.children[0], boxMesh = fa.box.children[0];
    const local = (m) => {
      m.updateMatrixWorld(true);
      const inv = new T.Matrix4().copy(m.matrixWorld).invert();
      const pa = m.geometry.attributes.position, p = new T.Vector3(), out = [];
      for (let i = 0; i < pa.count; i++) { p.fromBufferAttribute(pa, i).applyMatrix4(inv); out.push([p.x, p.y, p.z]); }
      return out;
    };
    const layerize = (arr, name) => {
      const ys = [...new Set(arr.map(p => +p[1].toFixed(5)))].sort((a, b) => a - b);
      const rows = ys.map(y => {
        const set = arr.filter(p => Math.abs(p[1] - y) < 1e-5);
        return {
          y, n: set.length,
          x: [f(Math.min(...set.map(p => p[0]))), f(Math.max(...set.map(p => p[0])))],
          z: [f(Math.min(...set.map(p => p[2]))), f(Math.max(...set.map(p => p[2])))],
        };
      });
      return { name, rows };
    };
    // 世界 y 分层（便于直接和盒口对比）
    const world = (m) => {
      m.updateMatrixWorld(true);
      const pa = m.geometry.attributes.position, p = new T.Vector3(), out = [];
      for (let i = 0; i < pa.count; i++) { p.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld); out.push([p.x, p.y, p.z]); }
      return out;
    };
    const L = layerize(local(lidMesh), 'lid-local');
    const B = layerize(local(boxMesh), 'box-local');
    // 盒盖 mesh 的 world 矩阵（含缩放）
    const pos = new T.Vector3(), q = new T.Quaternion(), sc = new T.Vector3();
    lidMesh.matrixWorld.decompose(pos, q, sc);
    return {
      lidScale: sc.toArray().map(x => f(x, 4)),
      lidLocalLayers: L.rows.map(r => `${r.y}  n=${r.n}  x[${r.x[0]},${r.x[1]}]  z[${r.z[0]},${r.z[1]}]`),
      boxLocalLayers: B.rows.map(r => `${r.y}  n=${r.n}  x[${r.x[0]},${r.x[1]}]  z[${r.z[0]},${r.z[1]}]`),
      lidWorldY: (() => { const w = world(lidMesh); return [f(Math.min(...w.map(p => p[1]))), f(Math.max(...w.map(p => p[1])))]; })(),
      boxWorldY: (() => { const w = world(boxMesh); return [f(Math.min(...w.map(p => p[1]))), f(Math.max(...w.map(p => p[1])))]; })(),
      lidCarrierPos: fa.lid.position.toArray().map(x => f(x)),
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
