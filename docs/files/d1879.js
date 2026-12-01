/* 第 171 轮：为「扣盖下沉 9.6 mm」重解 IK
 * 现有 capDrop7 让盒盖「插口底面」停在盒口沿上（2.1271），盖沿悬空 9.6 mm。
 * 正确落位：盖沿（108.6 法兰底面）压在盒口沿 2.1269 上 → 整只盖要再下去 9.6 mm，
 *           同时插口（96.6）进盒口（97.8）、盖顶变成 2.1366。
 * 本脚本用页面里自己的 FK 做牛顿迭代，解出 j2/j3/j5（j1 不动、工具轴保持竖直）。
 */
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
    while (n < 40000) { orig(0.0333); n++; if (fa.stage === 6 && fa.seg >= 10 && fa.t < 0.02) break; if (!fa.active) break; }
    v.scene.updateMatrixWorld(true);

    const ang = (rig, axis) => {
      const q = rig.quaternion;
      const s = axis === 'x' ? q.x : q.y;
      return 2 * Math.atan2(s, q.w);
    };
    const j1 = ang(fa.rigs.J1, 'y'), j2 = ang(fa.rigs.J2, 'x'), j3 = ang(fa.rigs.J3, 'x'), j5 = ang(fa.rigs.J5, 'x');

    const P = () => fa.vacPoint().clone();
    const up = () => { const m = fa.vac.matrixWorld.elements; return [m[4], m[5], m[6]]; };

    const p0 = P(), u0 = up();
    const L = [];
    L.push(`seg=${fa.seg} t=${fa.t.toFixed(3)} j=${[j1, j2, j3, j5].map(x => (x * 180 / Math.PI).toFixed(4)).join(', ')}`);
    L.push(`vac=(${p0.x.toFixed(5)}, ${p0.y.toFixed(5)}, ${p0.z.toFixed(5)})  up=(${u0.map(x => x.toFixed(4)).join(',')})`);

    // 目标：x/z 不变，y 降 9.6 mm，工具轴仍指 +Y
    const f = (q) => {
      fa.setPose({ j1, j2: q[0], j3: q[1], j5: q[2] });
      v.scene.updateMatrixWorld(true);
      const p = P(), u = up();
      return [p.x - p0.x, p.y - 2.13661, p.z - p0.z, u[1] - 1.0];
    };
    // 3 未知量 / 3 约束（x、y、z 中 x/z 同向冗余 —— 取 y、x、竖直度）
    const g = (q) => { const r = f(q); return [r[1], r[0], r[3]]; };

    let q = [j2, j3, j5];
    for (let it = 0; it < 60; it++) {
      const r0 = g(q);
      const err = Math.max(...r0.map(Math.abs));
      if (it % 10 === 0) L.push(`  it${it} err=${(err * 1000).toFixed(4)}mm q=${q.map(x => (x * 180 / Math.PI).toFixed(4)).join(',')}`);
      if (err < 2e-7) { L.push(`  ✓ 收敛 it${it} err=${(err * 1e6).toFixed(3)} nm`); break; }
      const J = [[], [], []];
      const h = 1e-6;
      for (let k = 0; k < 3; k++) {
        const qq = q.slice(); qq[k] += h;
        const rk = g(qq);
        for (let i = 0; i < 3; i++) J[i][k] = (rk[i] - r0[i]) / h;
      }
      // 解 3x3
      const A = J.map((row, i) => row.concat([-r0[i]]));
      for (let i = 0; i < 3; i++) {
        let piv = i;
        for (let k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[piv][i])) piv = k;
        [A[i], A[piv]] = [A[piv], A[i]];
        for (let k = i + 1; k < 3; k++) {
          const m = A[k][i] / A[i][i];
          for (let c = i; c < 4; c++) A[k][c] -= m * A[i][c];
        }
      }
      const dx = [0, 0, 0];
      for (let i = 2; i >= 0; i--) {
        let s = A[i][3];
        for (let c = i + 1; c < 3; c++) s -= A[i][c] * dx[c];
        dx[i] = s / A[i][i];
      }
      for (let k = 0; k < 3; k++) q[k] += Math.max(-0.05, Math.min(0.05, dx[k]));
    }

    fa.setPose({ j1, j2: q[0], j3: q[1], j5: q[2] });
    v.scene.updateMatrixWorld(true);
    const p1 = P(), u1 = up();
    L.push(`解出 j2=${q[0].toFixed(6)} j3=${q[1].toFixed(6)} j5=${q[2].toFixed(6)}  (j1=${j1.toFixed(5)} 不变)`);
    L.push(`新 vac=(${p1.x.toFixed(5)}, ${p1.y.toFixed(5)}, ${p1.z.toFixed(5)})  up=(${u1.map(x => x.toFixed(4)).join(',')})`);
    L.push(`Δy=${((p1.y - p0.y) * 1000).toFixed(3)} mm   Δx=${((p1.x - p0.x) * 1000).toFixed(3)}  Δz=${((p1.z - p0.z) * 1000).toFixed(3)}`);
    L.push(`角度(deg) j2=${(q[0] * 180 / Math.PI).toFixed(5)} j3=${(q[1] * 180 / Math.PI).toFixed(5)} j5=${(q[2] * 180 / Math.PI).toFixed(5)}`);
    L.push(`旧值(deg) j2=${(j2 * 180 / Math.PI).toFixed(5)} j3=${(j3 * 180 / Math.PI).toFixed(5)} j5=${(j5 * 180 / Math.PI).toFixed(5)}`);
    L.push(`旧 rad: ${j2.toFixed(6)}, ${j3.toFixed(6)}, ${j5.toFixed(6)}`);
    return { text: L.join('\n'), j1, old: [j2, j3, j5], nw: q, vacOld: p0.toArray(), vacNew: p1.toArray() };
  });
  console.log(out.text);
  await b.close();
})();
