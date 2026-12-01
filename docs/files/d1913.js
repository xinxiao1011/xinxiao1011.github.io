/**
 * 第 136 轮：固定台盒位从 (0.4165,0.1233) 移到「右下定位角」(0.4050,0.3180) 后，
 * 一次重解所有指向这只盒子的关键帧。
 * 约束：j5 = π/2 − j2 − j3（工具轴竖直）；j1 自由（滑环 J6 已按 j1 抵消，爪口朝向不随 j1 变）。
 * 求解：先按「方位角 1:1 反向」定 j1，再用 (j2,j3) 打半径与高度，迭代 3 轮。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9563;
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream',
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

const X = 0.40500, Z = 0.31800;          // 新盒心
const BOX_ORIGIN_Y = 2.06850;             // 盒 group 原点
const GRIP_DROP = 0.06200;                // 夹爪：盒原点在爪口下方 62 mm

// 需要重解的姿态： [名字, 工具, 目标点]
const TASKS = [
  ['F1_FIX_GRIP ', 'grip', [X, BOX_ORIGIN_Y + GRIP_DROP, Z]],          // 2.1305
  ['F1_FIX_MID  ', 'grip', [X, BOX_ORIGIN_Y + GRIP_DROP + 0.090, Z]],
  ['F1_FIX_ABOVE', 'grip', [X, BOX_ORIGIN_Y + GRIP_DROP + 0.750, Z]],
  ['F2_LID_GRIP ', 'vac', [X, 2.13650, Z]],                            // 吸嘴贴盒盖顶 2.1365
  ['F2_LID_MID  ', 'vac', [X, 2.13650 + 0.090, Z]],
  ['F2_LID_ABOVE', 'vac', [X, 2.13650 + 0.220, Z]],
  ['F7_CAP_DROP ', 'vac', [X, 2.14621, Z]],                            // 盖扣好后盖顶 = 吸附面
  ['F7_CAP_MID  ', 'vac', [X, 2.14621 + 0.100, Z]],
  ['F7_CAP_ABOVE', 'vac', [X, 2.14621 + 0.220, Z]],
  ['F8_BOX_GRIP ', 'grip', [X, 2.13150, Z]],                           // 流程八爪口 2.1315
  ['F8_BOX_MID  ', 'grip', [X, 2.20150, Z]],
  ['F8_BOX_ABOVE', 'grip', [X, 2.28150, Z]],
];

(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new',
    args: ['--no-sandbox', '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const pg = await b.newPage();
  await pg.setViewport({ width: 900, height: 700, deviceScaleFactor: 1 });
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 180000 });
  await new Promise(r => setTimeout(r, 2500));

  const out = await pg.evaluate((TASKS, X, Z) => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = n => +n.toFixed(5);
    const L = [];
    const D = r => r * 180 / Math.PI;

    const setP = (j1, j2, j3, j5) => fa.setPose({ j1, j2, j3, j5 });
    const pt = (tool) => {
      if (tool === 'grip') { const g = fa.gripPoint(); return [g.x, g.y, g.z]; }
      const p = fa.vacPoint(); return [p.x, p.y, p.z];
    };
    const BASE = fa.rigs.J1.getWorldPosition(new T.Vector3());
    L.push(`base=(${f(BASE.x)}, ${f(BASE.y)}, ${f(BASE.z)})`);

    function solve(tool, target, j1seed) {
      let j1 = j1seed;
      let best = { j2: 0.4, j3: 0.7 };
      for (let pass = 0; pass < 4; pass++) {
        // 2D：j2 / j3
        best = { cost: Infinity, j2: 0.4, j3: 0.7 };
        for (let a = 0; a < 70; a++) {
          const j2 = -1.0 + a / 70 * 2.0;
          for (let c = 0; c < 70; c++) {
            const j3 = -1.0 + c / 70 * 2.0;
            setP(j1, j2, j3, Math.PI / 2 - j2 - j3);
            const g = pt(tool);
            const d = (g[0] - target[0]) ** 2 + (g[1] - target[1]) ** 2 + (g[2] - target[2]) ** 2;
            if (d < best.cost) best = { cost: d, j2, j3 };
          }
        }
        for (let it = 0; it < 3; it++) {
          const st = [0.03, 0.01, 0.003][it];
          for (const d2 of [-st, 0, st]) for (const d3 of [-st, 0, st]) {
            const j2 = best.j2 + d2, j3 = best.j3 + d3;
            setP(j1, j2, j3, Math.PI / 2 - j2 - j3);
            const g = pt(tool);
            const d = (g[0] - target[0]) ** 2 + (g[1] - target[1]) ** 2 + (g[2] - target[2]) ** 2;
            if (d < best.cost) best = { cost: d, j2, j3 };
          }
        }
        // 修正 j1：量当前方位与目标方位之差
        setP(j1, best.j2, best.j3, Math.PI / 2 - best.j2 - best.j3);
        const g = pt(tool);
        const azNow = Math.atan2(g[2] - BASE.z, g[0] - BASE.x);
        const azT = Math.atan2(target[2] - BASE.z, target[0] - BASE.x);
        let d = azT - azNow;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) < 1e-4) break;
        j1 -= d;   // j1 增大 → 方位减小
      }
      const j5 = Math.PI / 2 - best.j2 - best.j3;
      setP(j1, best.j2, best.j3, j5);
      const g = pt(tool);
      return { j1, j2: best.j2, j3: best.j3, j5, grip: g, err: Math.hypot(g[0] - target[0], g[1] - target[1], g[2] - target[2]) };
    }

    const res = {};
    for (const [name, tool, target] of TASKS) {
      const s = solve(tool, target, 0.95);
      res[name.trim()] = { j1: f(s.j1), j2: f(s.j2), j3: f(s.j3), j5: f(s.j5) };
      L.push(`${name} err=${(s.err * 1000).toFixed(2)}mm  j1=${f(s.j1)} j2=${f(s.j2)} j3=${f(s.j3)} j5=${f(s.j5)}`);
      L.push(`   ${tool}=(${s.grip.map(f)})  target=(${target.map(f)})`);
    }
    return { log: L.join('\n'), res };
  }, TASKS, X, Z);

  console.log(out.log);
  console.log('JSON=' + JSON.stringify(out.res));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
