// 流程三 IK：挂接点 = 阀针尖（J6 局部 z = 0.3302/s）
const puppeteer = require('puppeteer-core'), path = require('path'), http = require('http'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    s.end(d);
  });
});
(async () => {
  await new Promise(r => server.listen(9291, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9291/index.html?v=1', { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 800));
  const res = await pg.evaluate(() => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction, L = [];
    const f = (x, n = 4) => (+x).toFixed(n);
    const YAX = new THREE.Vector3(0, 1, 0), XAX = new THREE.Vector3(1, 0, 0), ZAX = new THREE.Vector3(0, 0, 1);
    const setP = p => {
      fa.rigs.J1.quaternion.setFromAxisAngle(YAX, p[0]);
      fa.rigs.J2.quaternion.setFromAxisAngle(XAX, p[1]);
      fa.rigs.J3.quaternion.setFromAxisAngle(XAX, p[2]);
      fa.rigs.J4.quaternion.setFromAxisAngle(ZAX, 0);
      fa.rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - p[1] - p[2]);
      fa.rigs.J6.quaternion.setFromAxisAngle(ZAX, p[0]);
      v.root.updateMatrixWorld(true);
    };
    // 世界缩放
    const s = fa.rigs.J6.getWorldScale(new THREE.Vector3()).x;
    L.push(`J6 world scale = ${f(s, 6)}`);
    // 法兰盘 mesh 相对 J6 原点的关系
    const fl = v.root.getObjectByName('IRB_J6_FLANGE');
    setP([0, 0.3, 0.7]);
    const j6p = fa.rigs.J6.getWorldPosition(new THREE.Vector3());
    const flb = new THREE.Box3().setFromObject(fl);
    L.push(`J6 world=(${f(j6p.x)},${f(j6p.y)},${f(j6p.z)})  flangeBB y ${f(flb.min.y)}~${f(flb.max.y)}  (J6下 ${f((j6p.y - flb.max.y) * 1000, 1)}~${f((j6p.y - flb.min.y) * 1000, 1)} mm)`);
    const flc = flb.getCenter(new THREE.Vector3());
    L.push(`flange center r=${f(Math.hypot(flc.x - j6p.x, flc.z - j6p.z) * 1000, 1)}mm`);

    /* ---- 阀的几何 ---- */
    const vg = v.dispenseValve.group;
    const vbb = new THREE.Box3().setFromObject(vg);
    L.push(`valve pos=(${f(vg.position.x)},${f(vg.position.y)},${f(vg.position.z)}) rotY=${f(vg.rotation.y)}  bb y ${f(vbb.min.y)}~${f(vbb.max.y)}`);
    // 阀顶（轴心竖直射线）
    const rc = new THREE.Raycaster();
    rc.set(new THREE.Vector3(vg.position.x, 3.2, vg.position.z), new THREE.Vector3(0, -1, 0));
    const ht = rc.intersectObjects([vg], true).filter(h => h.object.isMesh);
    L.push(`阀轴射线首中: ${ht[0] ? ht[0].object.name + ' @ ' + f(ht[0].point.y) : '无'}`);
    const H_TOP = ht[0] ? ht[0].point.y : 2.44;
    const H_TIP = vg.position.y;
    const LEN = H_TOP - H_TIP;
    L.push(`阀总长(针尖→阀顶) = ${f(LEN, 4)} m`);

    // 挂接局部 z：让阀顶贴住法兰盘“向下最深处”（flange min.y）
    const flangeDrop = j6p.y - flb.min.y;             // J6 → 法兰最下端 的世界距离
    const Zm = (flangeDrop + LEN) / s;
    L.push(`flangeDrop=${f(flangeDrop, 4)}  Zm(local)=${f(Zm, 5)}  → 挂接后阀顶在法兰最下端`);
    const ZmTip = Zm + LEN / s;
    L.push(`ZmTip(local, 针尖) = ${f(ZmTip, 5)}`);

    const face = p => { setP(p); return new THREE.Vector3(0, 0, Zm).applyMatrix4(fa.rigs.J6.matrixWorld); };

    const solve3 = (A, bv) => {
      const M = A.map((r, i) => [...r, bv[i]]);
      for (let c = 0; c < 3; c++) {
        let piv = c;
        for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
        if (Math.abs(M[piv][c]) < 1e-12) return null;
        [M[c], M[piv]] = [M[piv], M[c]];
        for (let r = 0; r < 3; r++) {
          if (r === c) continue;
          const k = M[r][c] / M[c][c];
          for (let j = c; j < 4; j++) M[r][j] -= k * M[c][j];
        }
      }
      return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
    };
    const refine = (p0, t) => {
      let p = p0.slice(), best = { p: p.slice(), n: Infinity };
      for (let it = 0; it < 240; it++) {
        const g = face(p);
        const err = [g.x - t.x, g.y - t.y, g.z - t.z];
        const n = Math.hypot(...err);
        if (n < best.n) best = { p: p.slice(), n };
        if (n < 1e-7) break;
        const eps = 1e-5, J = [];
        for (let k = 0; k < 3; k++) {
          const q = p.slice(); q[k] += eps;
          const gq = face(q);
          J.push([(gq.x - g.x) / eps, (gq.y - g.y) / eps, (gq.z - g.z) / eps]);
        }
        const Jt = [0, 1, 2].map(c => J.map(r => r[c]));
        let dp = null;
        for (const lam of [1e-8, 1e-6, 1e-4, 1e-2, 1e-1, 1]) {
          const A = [0, 1, 2].map(i => [0, 1, 2].map(j =>
            Jt[i].reduce((s2, _, k) => s2 + Jt[i][k] * J[k][j], 0) + (i === j ? lam : 0)));
          const rhs = [0, 1, 2].map(i => -Jt[i].reduce((s2, _, k) => s2 + Jt[i][k] * err[k], 0));
          const cand = solve3(A, rhs);
          if (cand) { dp = cand; break; }
        }
        if (!dp) break;
        const mx = Math.max(...dp.map(Math.abs));
        const sc = mx > 0.08 ? 0.08 / mx : 1;
        for (let k = 0; k < 3; k++) p[k] += dp[k] * sc;
      }
      const g = face(best.p);
      return { p: best.p, err: best.n, g };
    };
    const coarse = (t) => {
      let best = null;
      for (let j1 = 0; j1 <= 3.35; j1 += 0.05) {
        for (let j2 = -0.7; j2 <= 1.45; j2 += 0.04) {
          for (let j3 = -0.85; j3 <= 0.95; j3 += 0.04) {
            const p = face([j1, j2, j3]);
            const d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
            if (!best || d < best.d) best = { d, p: [j1, j2, j3] };
            if (best.d < 0.006) break;
          }
        }
      }
      return best;
    };
    const solve = (t, hint) => {
      let r = hint ? refine(hint, t) : null;
      if (!r || r.err > 1e-4) {
        const c = coarse(t);
        const r2 = refine(c.p, t);
        if (!r || r2.err < r.err) r = r2;
      }
      return r;
    };
    const fmt = (name, r) => {
      const j5 = Math.PI / 2 - r.p[1] - r.p[2];
      return `${name.padEnd(12)} err=${f(r.err * 1000, 3)}mm { j1: ${f(r.p[0])}, j2: ${f(r.p[1])}, j3: ${f(r.p[2])}, j5: ${f(j5)} } pt=(${f(r.g.x)},${f(r.g.y)},${f(r.g.z)})`;
    };

    const VX = vg.position.x, VZ = vg.position.z;     // 阀轴
    const SC = { x: 0.533, z: -0.122 };               // 芯片中心
    const R = 0.028;
    const GLUE_Y = 2.0202;                            // 针尖离芯片面 3 mm

    const reqs = [
      ['vlvGrip', { x: VX, y: H_TIP, z: VZ }],
      ['vlvAbove', { x: VX, y: H_TIP + 0.16, z: VZ }],
      ['glueUp', { x: SC.x, y: GLUE_Y + 0.09, z: SC.z }],
      ['G_A', { x: SC.x - R, y: GLUE_Y, z: SC.z - R }],
      ['G_B', { x: SC.x + R, y: GLUE_Y, z: SC.z - R }],
      ['G_C', { x: SC.x + R, y: GLUE_Y, z: SC.z + R }],
      ['G_D', { x: SC.x - R, y: GLUE_Y, z: SC.z + R }],
    ];
    const KF = {};
    let hint = null;
    for (const [nm, t] of reqs) {
      const r = solve(t, hint);
      KF[nm] = r.p; hint = r.p;
      L.push(fmt(nm, r));
    }
    L.push('\n--- JS 常量 ---');
    for (const [k, p] of Object.entries(KF)) {
      const j5 = Math.PI / 2 - p[1] - p[2];
      L.push(`  ${k}: { j1: ${f(p[0])}, j2: ${f(p[1])}, j3: ${f(p[2])}, j5: ${f(j5)} },`);
    }
    L.push(`  Zm: ${f(Zm, 5)},  ZmTip: ${f(ZmTip, 5)},  H_TOP: ${f(H_TOP)},  LEN: ${f(LEN, 4)}`);
    return L.join('\n');
  });
  console.log(res);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
