/**
 * 新待机角（j1 = 128.909°，小臂正对屏幕右方）的净空检查：
 *   ① 待机姿态下，把「机械臂 × 静态件」包围盒干涉全列出来，并给出最近的实际顶点距离；
 *   ② 从工作零位（12°）扫到待机位（128.9°），逐度检查是否有**新增**干涉对；
 *   ③ 顺带打印腕部世界坐标与到最近静态件的距离，确认扫掠弧段不擦东西。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9492;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};
const srv = http.createServer((q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') u = '/index.html';
  fs.readFile(path.join(ROOT, u), (e, d) => {
    if (e) { r.writeHead(404); return r.end('nf'); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(u)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    r.end(d);
  });
});

const IDLE_J1 = 2.2504;      // 128.909°
const REST = 0.2098;

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 1200));

  const res = await pg.evaluate((IDLE, REST) => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction, root = v.root;
    const isArm = o => { for (let p = o; p; p = p.parent) if (/^RIG_J/.test(p.name || '')) return true; return false; };
    const PROPS = /补_夹爪|补_吸盘|^盒|盒盖|芯片|散热器|胶线|气浪|扫描|识别框|工件/;
    const arm = [], stat = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      if (isArm(o)) arm.push(o); else if (!PROPS.test(o.name || '')) stat.push(o);
    });
    const pose = j1 => { fa.setPose({ j1, j2: 0, j3: 0, j5: Math.PI / 2 }); root.updateMatrixWorld(true); };
    const pairs = () => {
      const A = arm.map(o => ({ n: o.name, o, b: new T.Box3().setFromObject(o) }));
      const S = stat.map(o => ({ n: o.name, b: new T.Box3().setFromObject(o) }));
      const hit = new Map();
      for (const a of A) for (const s of S) {
        if (!a.b.intersectsBox(s.b)) continue;
        const ix = Math.min(a.b.max.x, s.b.max.x) - Math.max(a.b.min.x, s.b.min.x);
        const iy = Math.min(a.b.max.y, s.b.max.y) - Math.max(a.b.min.y, s.b.min.y);
        const iz = Math.min(a.b.max.z, s.b.max.z) - Math.max(a.b.min.z, s.b.min.z);
        const pen = Math.min(ix, iy, iz) * 419.1;
        if (pen > 2) hit.set(a.n + ' × ' + s.n, +pen.toFixed(1));
      }
      return hit;
    };

    // 顶点级最近距离（只用涉及的部件，避免爆量）
    const verts = o => {
      const out = [];
      o.updateWorldMatrix(true, false);
      o.traverse(k => {
        if (!k.isMesh) return;
        const pos = k.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 4000));
        for (let i = 0; i < pos.count; i += step) {
          out.push(new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(k.matrixWorld));
        }
      });
      return out;
    };
    const minDist = (a, s) => {
      const va = verts(a), vs = verts(s);
      let m = 1e9;
      for (const p of va) for (const q of vs) { const d = p.distanceTo(q); if (d < m) m = d; }
      return m * 419.1;   // mm
    };

    pose(REST); const basePairs = pairs();
    pose(IDLE); const idlePairs = pairs();

    // 待机位最近的静态件（按包围盒距离）
    const wrist = fa.rigs.J6.getWorldPosition(new T.Vector3());
    const elbow = fa.rigs.J3.getWorldPosition(new T.Vector3());
    const near = stat.map(o => {
      const bb = new T.Box3().setFromObject(o);
      const d = bb.distanceToPoint(wrist);
      return { n: o.name, d: +(d * 419.1).toFixed(1) };
    }).sort((x, y) => x.d - y.d).slice(0, 6);

    // 顶点级复核：待机位里包围盒报警最狠的几对
    const worst = [...idlePairs.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k]) => {
      const [an, sn] = k.split(' × ');
      const a = arm.find(o => o.name === an), s = stat.find(o => o.name === sn);
      return { pair: k, mm: +minDist(a, s).toFixed(1) };
    });

    // 扫掠：12° → 128.9°，每 1°
    let rows = [];
    for (let deg = 12; deg <= 129; deg++) {
      pose(deg * Math.PI / 180);
      const now = pairs();
      const added = [...now.entries()].filter(([k]) => !basePairs.has(k));
      if (added.length) rows.push({ deg, added: added.sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, p]) => k + ' ' + p + 'mm') });
    }

    return {
      baseCount: basePairs.size,
      idleCount: idlePairs.size,
      idlePairs: [...idlePairs.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8),
      wrist: [+wrist.x.toFixed(3), +wrist.y.toFixed(3), +wrist.z.toFixed(3)],
      elbow: [+elbow.x.toFixed(3), +elbow.y.toFixed(3), +elbow.z.toFixed(3)],
      nearToWrist: near,
      vertexWorst: worst,
      sweepAdded: rows,
    };
  }, IDLE_J1, REST);

  console.log('工作零位干涉对:', res.baseCount, '| 待机位干涉对:', res.idleCount);
  console.log('待机位腕部:', res.wrist, ' 肘部:', res.elbow);
  console.log('腕部最近的静态件:');
  res.nearToWrist.forEach(n => console.log('   ', n.n, n.d + 'mm'));
  console.log('待机位包围盒报警（前 8）:');
  res.idlePairs.forEach(([k, p]) => console.log('   ', k, p + 'mm'));
  console.log('顶点级复核（前 5）:');
  res.vertexWorst.forEach(w => console.log('   ', w.pair, '→', w.mm + 'mm'));
  console.log('扫掠新增干涉采样点:', res.sweepAdded.length);
  res.sweepAdded.slice(0, 10).forEach(r => console.log('   j1=' + r.deg + '° →', r.added.join(' / ')));

  await b.close();
  srv.close();
})();
