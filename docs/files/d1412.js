/* 第 155 轮 l：用平面切割求两条传送带的真实横截面折线（精确到顶点） */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
    protocolTimeout: 900000,
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 800, height: 600 });
  await pg.goto('http://127.0.0.1:8137/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 300000 });
  await new Promise(r => setTimeout(r, 600));

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, rig = v.deviceRig;
    const inv = rig ? rig.matrixWorld.clone().invert() : new T.Matrix4();
    const R = n => +n.toFixed(4);
    // 切平面 axis=const，返回 (h, y) 交点
    const cut = (name, axis, at) => {
      const o = v.scene.getObjectByName(name);
      o.updateMatrixWorld(true);
      const m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      const g = o.geometry, pos = g.attributes.position, idx = g.index;
      const tri = idx ? idx.count / 3 : pos.count / 3;
      const P = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
      const pts = [];
      const A = axis === 'x' ? 'x' : 'z';
      for (let t = 0; t < tri; t++) {
        for (let k = 0; k < 3; k++) {
          const i = idx ? idx.getX(t * 3 + k) : t * 3 + k;
          P[k].fromBufferAttribute(pos, i).applyMatrix4(m);
        }
        for (let k = 0; k < 3; k++) {
          const p = P[k], q = P[(k + 1) % 3];
          const dp = p[A] - at, dq = q[A] - at;
          if ((dp > 0 && dq > 0) || (dp < 0 && dq < 0)) continue;
          if (dp === 0 && dq === 0) continue;
          const u = dp / (dp - dq);
          const other = A === 'x' ? 'z' : 'x';
          const h = p[other] + (q[other] - p[other]) * u;
          const y = p.y + (q.y - p.y) * u;
          pts.push([R(h), R(y)]);
        }
      }
      // 合并重复点
      const uniq = [];
      for (const p of pts) {
        if (!uniq.some(q => Math.abs(q[0] - p[0]) < 1e-4 && Math.abs(q[1] - p[1]) < 1e-4)) uniq.push(p);
      }
      uniq.sort((a2, b2) => a2[0] - b2[0] || a2[1] - b2[1]);
      return { n: uniq.length, pts: uniq };
    };
    return {
      a04: cut('工作台_台面04', 'z', 0.80),
      a04b: cut('工作台_台面04', 'z', 1.40),
      b09: cut('工作台_台面09', 'x', -0.40),
      b09b: cut('工作台_台面09', 'x', 0.30),
    };
  });

  for (const k of Object.keys(out)) {
    console.log('===', k, 'pts', out[k].n);
    // 只打印上半部分（y > 1.9）并压缩
    out[k].pts.filter(p => p[1] > 1.90).forEach(p => console.log('  ' + p[0] + ' , ' + p[1]));
  }
  await b.close();
})();
