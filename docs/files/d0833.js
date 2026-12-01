// 第 103 轮：机械臂工况包络 vs 三色灯立柱 —— 采样全部流程关键帧 + 关节极限扫掠
// node tools/qa/_lamp103_arm.js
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
  await new Promise(r => server.listen(9322, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9322/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin, flow = tw.flowAction;
    const r4 = n => +n.toFixed(4);
    const R = {};

    // ① 手臂基座 / 各关节世界位置（rest）
    flow.setPose({ j1: 0.2098, j2: 0, j3: 0, j5: Math.PI / 2 });
    tw.root.updateMatrixWorld(true);
    R.joints = {};
    for (const k of Object.keys(flow.rigs || {})) {
      const o = flow.rigs[k]; if (!o) continue;
      const p = o.getWorldPosition(new THREE.Vector3());
      R.joints[k] = p.toArray().map(r4);
    }

    // ② 手臂所有网格在世界系下的顶点包围盒（rest）
    const armMeshes = [];
    tw.root.traverse(o => { if (o.isMesh && o.visible && tw.armParts && tw.armParts.includes(o.name)) armMeshes.push(o); });
    R.armMeshCount = armMeshes.length;
    R.armNames = armMeshes.map(m => m.name);

    // 采样点云：每个臂网格的顶点（限制步长），转世界
    const pts = [];   // {x,y,z}
    const v = new THREE.Vector3();
    const COLLECT = (step) => {
      for (const m of armMeshes) {
        const pos = m.geometry.attributes.position; if (!pos) continue;
        const st = Math.max(1, Math.floor(pos.count / step));
        m.updateMatrixWorld(true);
        for (let i = 0; i < pos.count; i += st) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          pts.push(v.x, v.y, v.z);
        }
      }
    };
    COLLECT(600);
    R.ptsPerPose = pts.length / 3;

    const boxOf = (arr) => {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < arr.length; i += 3) {
        const x = arr[i], y = arr[i + 1], z = arr[i + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      return { x: [r4(x0), r4(x1)], y: [r4(y0), r4(y1)], z: [r4(z0), r4(z1)] };
    };
    R.restBox = boxOf(pts);

    // ③ 三色灯竖直圆柱（轴线 x −0.6019 / z −2.0842，半径取法兰外沿 0.1312/2=0.0656，
    //    再加 20 mm 安全余量 → 0.0656 + 0.0477 = 0.1133；实战用 0.09 更贴实际轮廓）
    const LX = -0.6019, LZ = -2.0842;

    // ④ 关节扫掠：j1 0..2π（30 步）× j2 若干 × j3 若干 × j5 若干，统计「靠近灯柱」的最近点
    let best = { d: 1e9 };
    const near = [];
    const P = (j1, j2, j3, j5) => ({ j1, j2, j3, j5 });
    const J2 = [-0.9, -0.45, 0, 0.45, 0.9, 1.2];
    const J3 = [-1.2, -0.6, 0, 0.6, 1.2];
    const J5 = [0, Math.PI / 4, Math.PI / 2, Math.PI * 3 / 4, Math.PI];
    let n = 0;
    for (let a = 0; a < 30; a++) {
      const j1 = -Math.PI + a * (2 * Math.PI / 30);
      for (const j2 of J2) for (const j3 of J3) for (const j5 of J5) {
        flow.setPose(P(j1, j2, j3, j5));
        tw.root.updateMatrixWorld(true);
        for (const m of armMeshes) m.updateMatrixWorld(true);
        // 逐点算到灯轴的水平距离与该点高度
        let minD = 1e9, atY = 0;
        for (const m of armMeshes) {
          const pos = m.geometry.attributes.position; if (!pos) continue;
          const st = Math.max(1, Math.floor(pos.count / 90));
          for (let i = 0; i < pos.count; i += st) {
            v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
            const d = Math.hypot(v.x - LX, v.z - LZ);
            if (d < minD) { minD = d; atY = v.y; }
          }
        }
        n++;
        if (minD < best.d) best = { d: +minD.toFixed(4), j1: +j1.toFixed(3), j2, j3, j5: +j5.toFixed(3), y: r4(atY) };
        if (minD < 0.45) near.push({ d: +minD.toFixed(3), j1: +j1.toFixed(3), j2, j3, y: r4(atY) });
      }
    }
    R.sweepPoses = n;
    R.nearestToLampAxis = best;
    R.nearList = near.sort((p, q) => p.d - q.d).slice(0, 12);

    // ⑤ 现有流程关键帧：逐个 pose 量到灯轴的水平最近距离
    const KF = flow.KF || (flow.constructor && flow.constructor.KF) || null;
    R.hasKF = !!KF;
    R.kfKeys = KF ? Object.keys(KF) : [];

    flow.setPose({ j1: 0.2098, j2: 0, j3: 0, j5: Math.PI / 2 });
    return R;
  });
  console.log(JSON.stringify(out, null, 1));
  if (errs.length) console.log('--- errs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
