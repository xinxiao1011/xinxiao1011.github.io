// 第 103 轮：按高度分层统计 —— 手臂在高度 y 处与灯轴的最小水平距离（决定灯最高能到多少）
// node tools/qa/_lamp103_bands.js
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
  await new Promise(r => server.listen(9324, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 700 });
  const errs = [];
  pg.on('pageerror', e => errs.push('[pageerror] ' + e.message));
  await pg.goto('http://127.0.0.1:9324/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 150000 });

  const KFS = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/qa/_scratch/_kf103.json'), 'utf8'));
  const out = await pg.evaluate((kfsJson) => {
    const KFARR = JSON.parse(kfsJson);
    const THREE = window.__THREE, tw = window.__twin, flow = tw.flowAction;
    const r3 = n => +n.toFixed(3), r4 = n => +n.toFixed(4);
    const LX = -0.6019, LZ = -2.0842;
    const J1 = flow.rigs.J1.getWorldPosition(new THREE.Vector3());
    const armMeshes = [];
    tw.root.traverse(o => { if (o.isMesh && o.visible && tw.armParts.includes(o.name)) armMeshes.push(o); });
    for (const m of armMeshes) if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const v = new THREE.Vector3();

    // 高度分层（每 0.05 一档，从 2.20 到 3.40）
    const Y0 = 2.20, DY = 0.05, NB = 26;
    const bands = Array.from({ length: NB }, () => ({ d: 1e9, w: null }));
    const put = (y, d, info) => {
      const k = Math.floor((y - Y0) / DY);
      if (k < 0 || k >= NB) return;
      if (d < bands[k].d) { bands[k].d = d; bands[k].w = info; }
    };

    const P = (j1, j2, j3, j5) => ({ j1, j2, j3, j5 });
    // j1：±170 全行程 2.5° + 灯方位 ±5° 内 0.5° 精扫
    const degs = [];
    for (let d = -170; d <= 170; d += 2.5) degs.push(d);
    for (let d = -170; d <= -166; d += 0.5) degs.push(d);
    const J2 = [-0.3, 0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4];
    const J3 = [-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2];
    const J5 = [0, Math.PI / 4, Math.PI / 2, Math.PI * 3 / 4];

    let nPose = 0, nPts = 0;
    for (const deg of degs) for (const j2 of J2) for (const j3 of J3) for (const j5 of J5) {
      flow.setPose(P(deg * Math.PI / 180, j2, j3, j5));
      tw.root.updateMatrixWorld(true);
      nPose++;
      const info = { j1: r3(deg), j2, j3, j5: r3(j5) };
      for (const m of armMeshes) {
        const pos = m.geometry.attributes.position; if (!pos) continue;
        const st = Math.max(1, Math.floor(pos.count / 200));
        for (let i = 0; i < pos.count; i += st) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          if (v.y < Y0) continue;
          nPts++;
          put(v.y, Math.hypot(v.x - LX, v.z - LZ), info);
        }
      }
    }
    const table = bands.map((b, k) => ({
      y: [r3(Y0 + k * DY), r3(Y0 + (k + 1) * DY)],
      minD: b.d === 1e9 ? null : r4(b.d),
      minDmm: b.d === 1e9 ? null : Math.round(b.d / 0.00238555),
      worst: b.w,
    }));

    // 同时：真实流程关键帧逐个量（这些才是“运作时”真正会走到的姿态）
    const kfRes = [];
    KFARR.forEach((p, idx) => {
      flow.setPose(p);
      tw.root.updateMatrixWorld(true);
      let md = 1e9, my = 0;
      for (const m of armMeshes) {
        const pos = m.geometry.attributes.position; if (!pos) continue;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          const d = Math.hypot(v.x - LX, v.z - LZ);
          if (d < md) { md = d; my = v.y; }
        }
      }
      kfRes.push({ i: idx, j1: r3(p.j1), j2: p.j2, j3: p.j3, d: r4(md), y: r4(my), mm: Math.round(md / 0.00238555) });
    });
    kfRes.sort((a, b2) => a.d - b2.d);

    flow.setPose({ j1: 0.2098, j2: 0, j3: 0, j5: Math.PI / 2 });
    return { poses: nPose, pts: nPts, table, kfCount: KFARR.length, kfNearest: kfRes.slice(0, 8) };
  }, JSON.stringify(KFS));
  console.log(JSON.stringify(out, null, 1));
  if (errs.length) console.log('--- errs ---\n' + errs.join('\n'));
  await b.close(); server.close();
})();
