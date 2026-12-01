/* 第 171 轮：把 capMid7 一起下沉 9.6 mm（保持下降段长度不变，横向漂移不变差） */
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
    fa.trigger();
    let n = 0;
    while (n < 40000) { fa.update(0.0333); n++; if (fa.stage === 6 && fa.seg >= 9) break; if (!fa.active) break; }
    fa.active = false;
    v.scene.updateMatrixWorld(true);

    const ang = (rig, axis) => { const q = rig.quaternion; return 2 * Math.atan2(axis === 'x' ? q.x : q.y, q.w); };
    const j1 = ang(fa.rigs.J1, 'y'), j2 = ang(fa.rigs.J2, 'x'), j3 = ang(fa.rigs.J3, 'x'), j5 = ang(fa.rigs.J5, 'x');
    const P = () => fa.vacPoint().clone();
    const up = () => { const m = fa.vac.matrixWorld.elements; return [m[4], m[5], m[6]]; };
    const p0 = P(), u0 = up();
    const L = [];
    L.push(`seg=${fa.seg} j=${[j1, j2, j3, j5].map(x => (x * 180 / Math.PI).toFixed(5)).join(', ')}  vacY=${p0.y.toFixed(5)}`);

    const f = (q) => {
      fa.setPose({ j1, j2: q[0], j3: q[1], j5: q[2] });
      v.scene.updateMatrixWorld(true);
      const p = P(), u = up();
      return [p.x - p0.x, p.y - 2.23658, p.z - p0.z, u[1] - 1.0];
    };
    const g = (q) => { const r = f(q); return [r[1], r[0], r[3]]; };
    let q = [j2, j3, j5];
    for (let it = 0; it < 60; it++) {
      const r0 = g(q), err = Math.max(...r0.map(Math.abs));
      if (err < 2e-7) { L.push(`  ✓ 收敛 it${it}`); break; }
      const J = [[], [], []], h = 1e-6;
      for (let k = 0; k < 3; k++) { const qq = q.slice(); qq[k] += h; const rk = g(qq); for (let i = 0; i < 3; i++) J[i][k] = (rk[i] - r0[i]) / h; }
      const A = J.map((row, i) => row.concat([-r0[i]]));
      for (let i = 0; i < 3; i++) {
        let piv = i; for (let k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[piv][i])) piv = k;
        [A[i], A[piv]] = [A[piv], A[i]];
        for (let k = i + 1; k < 3; k++) { const m = A[k][i] / A[i][i]; for (let c = i; c < 4; c++) A[k][c] -= m * A[i][c]; }
      }
      const dx = [0, 0, 0];
      for (let i = 2; i >= 0; i--) { let s = A[i][3]; for (let c = i + 1; c < 3; c++) s -= A[i][c] * dx[c]; dx[i] = s / A[i][i]; }
      for (let k = 0; k < 3; k++) q[k] += Math.max(-0.05, Math.min(0.05, dx[k]));
    }
    fa.setPose({ j1, j2: q[0], j3: q[1], j5: q[2] });
    v.scene.updateMatrixWorld(true);
    const p1 = P(), u1 = up();
    L.push(`新 vacY=${p1.y.toFixed(5)}  Δy=${((p1.y - p0.y) * 1000).toFixed(3)}mm  up=(${u1.map(x => x.toFixed(4)).join(',')})`);
    L.push(`旧 rad: j2=${j2.toFixed(6)} j3=${j3.toFixed(6)} j5=${j5.toFixed(6)}`);
    L.push(`新 rad: j2=${q[0].toFixed(6)} j3=${q[1].toFixed(6)} j5=${q[2].toFixed(6)}   j1=${j1.toFixed(5)}`);
    L.push(`    角度: j2=${(q[0] * 180 / Math.PI).toFixed(5)} j3=${(q[1] * 180 / Math.PI).toFixed(5)} j5=${(q[2] * 180 / Math.PI).toFixed(5)}`);
    return L.join('\n');
  });
  console.log(out);
  await b.close();
})();
