// 第 103 轮：机械臂在 J1 ±170° 全行程内与「三色灯轴线」的最近侵入高度
// 目的：确定三色灯最高能加到多高而不被手臂扫到。
// node tools/qa/_lamp103_sweep.js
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
  await new Promise(r => server.listen(9323, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9323/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const out = await pg.evaluate(() => {
    const THREE = window.__THREE, tw = window.__twin, flow = tw.flowAction;
    const r3 = n => +n.toFixed(3), r4 = n => +n.toFixed(4);

    // 灯轴（法兰/底座/立柱/灯头同心）
    const LX = -0.6019, LZ = -2.0842;
    const R_LAMP = 0.0656;            // 灯头 Φ64 / 法兰 Φ110 的一半（法兰取最外沿）
    const R_HEAD = 0.032;             // 灯头半径（Φ64）
    const J1 = flow.rigs.J1.getWorldPosition(new THREE.Vector3());

    const armMeshes = [];
    tw.root.traverse(o => { if (o.isMesh && o.visible && tw.armParts.includes(o.name)) armMeshes.push(o); });
    for (const m of armMeshes) if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();

    const P = (j1, j2, j3, j5) => ({ j1, j2, j3, j5 });
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    const bboxNear = (m, R) => {
      // 局部 bbox 8 角 → 世界，取 XZ 到灯轴的最小距离（保守：只要 bbox 沾到就进候选）
      const bb = m.geometry.boundingBox, mw = m.matrixWorld;
      let best = 1e9;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(mw);
        const d = Math.hypot(v.x - LX, v.z - LZ);
        if (d < best) best = d;
      }
      // 用中心 + 半对角近似更保守
      const ctr = bb.getCenter(new THREE.Vector3()).applyMatrix4(mw);
      const rad = bb.getSize(new THREE.Vector3()).length() * 0.5 * Math.max(mw.elements[0], mw.elements[5], mw.elements[10]);
      return Math.hypot(ctr.x - LX, ctr.z - LZ) - rad;
    };

    const poses = [];
    // 灯在 −174.2°，J1 限位 ±170° → 只在 −170° 附近可能贴近，2° 粗扫 + 0.25° 精扫
    for (let d = -170; d <= 170; d += 2) poses.push(d);
    const fine = [];
    for (let d = -170; d <= -160; d += 0.25) fine.push(d);

    const J2 = [-0.6, -0.2, 0.2, 0.6, 1.0, 1.4];
    const J3 = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2];
    const J5 = [0, Math.PI / 4, Math.PI / 2, Math.PI * 3 / 4];

    let minYcontact = 1e9, minDall = 1e9, worst = null, reach = 0, nPose = 0, nCand = 0;
    // 只在“贴近灯轴”的候选姿态里做逐点量测
    const scan = (j1, j2, j3, j5) => {
      flow.setPose(P(j1, j2, j3, j5));
      tw.root.updateMatrixWorld(true);
      let cand = false;
      for (const m of armMeshes) { m.updateMatrixWorld(true); if (bboxNear(m, 0.35) < 0.30) { cand = true; break; } }
      nPose++;
      if (!cand) return;
      nCand++;
      for (const m of armMeshes) {
        const pos = m.geometry.attributes.position; if (!pos) continue;
        const st = Math.max(1, Math.floor(pos.count / 260));
        for (let i = 0; i < pos.count; i += st) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          const d = Math.hypot(v.x - LX, v.z - LZ);
          const rad = Math.hypot(v.x - J1.x, v.z - J1.z);
          if (rad > reach) reach = rad;
          if (d < minDall) minDall = d;
          if (d < R_LAMP + 0.010 && v.y < minYcontact) {          // 已侵入灯柱半径（+10 mm 余量）
            minYcontact = v.y;
            worst = { j1deg: r3(j1 * 180 / Math.PI), j2, j3, j5: r3(j5), d: r4(d), y: r4(v.y) };
          }
        }
      }
    };
    for (const deg of poses) for (const j2 of J2) for (const j3 of J3) for (const j5 of J5) scan(deg * Math.PI / 180, j2, j3, j5);
    for (const deg of fine) for (const j2 of J2) for (const j3 of J3) for (const j5 of J5) scan(deg * Math.PI / 180, j2, j3, j5);

    // 灯在基座坐标系下的方位角 / 半径
    const ang = Math.atan2(LX - J1.x, LZ - J1.z) * 180 / Math.PI;
    const rad = Math.hypot(LX - J1.x, LZ - J1.z);

    flow.setPose({ j1: 0.2098, j2: 0, j3: 0, j5: Math.PI / 2 });
    return {
      lampAzimuthDeg: r3(ang), lampRadiusWorld: r4(rad),
      lampRadiusMM: Math.round(rad / 0.00238555),
      j1Axis: J1.toArray().map(r4),
      armReachWorld: r4(reach), armReachMM: Math.round(reach / 0.00238555),
      posesScanned: nPose, posesNear: nCand,
      minDistToLampAxis: r4(minDall),
      minYIntrusion: minYcontact === 1e9 ? null : r4(minYcontact),
      worst,
    };
  });
  console.log(JSON.stringify(out, null, 1));
  if (errs.length) console.log('--- errs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
