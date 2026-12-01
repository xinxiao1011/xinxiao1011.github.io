/* 抬升途经点求解（第 123 轮）
 * ---------------------------------------------------------------------------
 * 抬升姿态抬到 440 mm 后，取放姿态 ↔ 抬升姿态的关节差变大，关节线性插值会在贴工件处
 * 横向漂 6~24 mm（盒口/爪间余量只有 0.x mm）。给每一对配一个「离落点 MID_MM」的途经点
 * （同 j1、同水平半径 → 竖直），插值先竖直抬升，再从高处转场。
 * 用法：node tools/qa/solve_lift_mid.js [MID_MM]
 * 产物：tools/qa/_docs_lift_mid.json
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const PORT = 9423;
const MM = 419.1;
const MID_MM = +(process.argv[2] || 90);
const MIN_STROKE = 150;              // 行程短于此不需要途经点

/* [表, 取放姿态, 抬升姿态, 途经点新名] */
const PAIRS = [
  ['KF', 'toolGrip', 'toolAbove', 'toolMid'],
  ['KF', 'srcGrip', 'srcAbove', 'srcMid'],
  ['KF', 'beltGrip', 'beltAbove', 'beltMid'],
  ['KF', 'fixGrip', 'fixAbove', 'fixMid'],
  ['KF2', 'lidGrip', 'lidAbove', 'lidMid'],
  ['KF2', 'seatBGrip', 'seatBAbove', 'seatBMid'],
  ['KF2', 'chipGrip', 'chipAbove', 'chipMid'],
  ['KF2', 'seatCGrip', 'seatCAbove', 'seatCMid'],
  ['KF3', 'vlvGrip', 'vlvAbove', 'vlvMid'],
  ['KF4', 'calibGrip', 'calibAbove', 'calibMid'],
  ['KF4', 'beltGrip4', 'beltAbove4', 'beltMid4'],
  ['KF5', 'pressTouch', 'pressAbove', 'pressMid'],
  ['KF6', 'heatGrip6', 'heatAbove6', 'heatMid6'],
  ['KF6', 'hotDrop6', 'hotAbove6', 'hotMid6'],
  ['KF6', 'tblDrop6', 'tblAbove6', 'tblMid6'],
  ['KF6', 'boxDrop6', 'boxAbove6', 'boxMid6'],
  ['KF7', 'seatGrip7', 'seatAbove7', 'seatMid7'],
  ['KF8', 'boxGrip8', 'boxAbove8', 'boxMid8'],
  ['KF8', 'beltSeat8', 'beltHigh8', 'beltMid8'],
];

function parsePoses(file) {
  const src = fs.readFileSync(file, 'utf8');
  const out = {};
  const reBlock = /const (KF\d*) = \{([\s\S]*?)\n\};/g;
  let m;
  while ((m = reBlock.exec(src))) {
    const reLine = /^\s*(\w+):\s*\{\s*j1:\s*(-?[\d.]+),\s*j2:\s*(-?[\d.]+),\s*j3:\s*(-?[\d.]+),\s*j5:\s*(-?[\d.]+)\s*\}/gm;
    let n;
    while ((n = reLine.exec(m[2]))) out[m[1] + '|' + n[1]] = { j1: +n[2], j2: +n[3], j3: +n[4], j5: +n[5] };
  }
  return out;
}

(async () => {
  const poses = parsePoses(path.join(ROOT, 'js/flowaction.js'));
  const server = http.createServer((q, s) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    fs.readFile(f, (e, d) => {
      if (e) { s.writeHead(404); return s.end('nf'); }
      s.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      s.end(d);
    });
  });
  await new Promise(r => server.listen(PORT, r));

  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'],
  });
  const pg = await browser.newPage();
  await pg.setViewport({ width: 800, height: 600 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });

  const out = await pg.evaluate((pairs, poses, MID_MM, MIN_STROKE, MM) => {
    const THREE = window.__THREE, fa = window.__twin.flowAction, rigs = fa.rigs;
    const XAX = new THREE.Vector3(1, 0, 0), YAX = new THREE.Vector3(0, 1, 0);
    const p6 = new THREE.Vector3();
    const fk = (j1, j2, j3) => {
      rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
      rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
      rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
      rigs.J5.quaternion.setFromAxisAngle(XAX, Math.PI / 2 - j2 - j3);
      rigs.J6.updateWorldMatrix(true, false);
      return p6.setFromMatrixPosition(rigs.J6.matrixWorld).clone();
    };
    fk(0, 0, 0);
    const S = rigs.J2.getWorldPosition(new THREE.Vector3());
    const res = [];

    for (const [table, gName, aName, midName] of pairs) {
      const g = poses[table + '|' + gName], a = poses[table + '|' + aName];
      if (!g || !a) { res.push({ table, midName, err: '缺姿态' }); continue; }
      const gp = fk(g.j1, g.j2, g.j3);
      const ap = fk(a.j1, a.j2, a.j3);
      const stroke = (ap.y - gp.y) * MM;
      if (stroke < MIN_STROKE) { res.push({ table, midName, skip: true, stroke: +stroke.toFixed(0) }); continue; }

      const r0 = Math.hypot(gp.x - S.x, gp.z - S.z);
      const targetY = gp.y + MID_MM / MM;        // 离落点 MID_MM
      let best = null;
      const N2 = 110, N3 = 160;
      for (let i = 0; i <= N2; i++) {
        const j2 = -0.85 + i / N2 * 2.45;
        for (let k = 0; k <= N3; k++) {
          const j3 = -1.75 + k / N3 * 4.15;
          const pos = fk(g.j1, j2, j3);
          const r = Math.hypot(pos.x - S.x, pos.z - S.z);
          const dr = Math.abs(r - r0) * MM;
          if (dr > 6) continue;
          const dy = Math.abs(pos.y - targetY) * MM;
          const cost = dy + dr * 3 + (Math.abs(j2 - g.j2) + Math.abs(j3 - g.j3)) * 4;   // 连续优先
          if (!best || cost < best.cost) best = { cost, j2, j3 };
        }
      }
      if (!best) { res.push({ table, midName, err: '无解' }); continue; }

      let { j2, j3 } = best;
      for (let step = 0.02; step > 1e-5; step *= 0.5) {
        let improved = true;
        while (improved) {
          improved = false;
          let cur = Math.abs(fk(g.j1, j2, j3).y - targetY);
          for (const [da, db] of [[step, 0], [-step, 0], [0, step], [0, -step], [step, -step], [-step, step]]) {
            const pos = fk(g.j1, j2 + da, j3 + db);
            const r = Math.hypot(pos.x - S.x, pos.z - S.z);
            if (Math.abs(r - r0) * MM > 3) continue;
            const c = Math.abs(pos.y - targetY) + Math.abs(r - r0) * 3;
            if (c < cur - 1e-7) { j2 += da; j3 += db; cur = c; improved = true; }
          }
        }
      }
      const fin = fk(g.j1, j2, j3);
      res.push({
        table, midName, gripName: gName, aboveName: aName,
        j1: +g.j1.toFixed(4),
        j2: +j2.toFixed(4),
        j3: +j3.toFixed(4),
        j5: +(Math.PI / 2 - j2 - j3).toFixed(4),
        stroke: +stroke.toFixed(0),
        mid: +((fin.y - gp.y) * MM).toFixed(0),
        r: +(r0 * MM).toFixed(1),
        resid: +((fin.y - targetY) * MM).toFixed(2),
      });
    }
    return res;
  }, PAIRS, poses, MID_MM, MIN_STROKE, MM);

  for (const r of out) {
    if (r.err) { console.log(`  ✗ ${r.table}.${r.midName} ${r.err}`); continue; }
    if (r.skip) { console.log(`  – ${r.table}.${r.midName} 行程 ${r.stroke} mm，无需途经点`); continue; }
    console.log(`  ✓ ${r.table}.${r.midName.padEnd(11)} j2 ${r.j2.toFixed(3)} j3 ${r.j3.toFixed(3)} `
      + `离落点 ${r.mid} mm  残差 ${r.resid} mm  r ${r.r} mm`);
  }
  fs.writeFileSync(path.join(__dirname, '_docs_lift_mid.json'),
    JSON.stringify({ mid_mm: MID_MM, poses: out }, null, 1), 'utf8');
  await browser.close();
  server.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
