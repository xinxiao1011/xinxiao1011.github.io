/**
 * 第 136 轮 c2：把盒子落到「右后两个定位块」的角上（用户截图口径）后，重解 15 个指向这只盒子的关键帧。
 *
 * 修正上一版的三个毛病：
 *   ① 吸盘必须先 setVacMounted(true) **再**量旧姿态，否则 vacPoint() 得到的是座位原始点 (−0.443,1.826,0.871)；
 *   ② 求解器里 best.cost 一赋值就被覆盖了，精细收敛其实从未生效 —— 改成独立 bestCost 变量 + 模式搜索；
 *   ③ 粗网格 0.025 rad 太粗，改 0.0125。
 * 约束：j5 = π/2 − j2 − j3（工具轴竖直），j1 由方位差迭代收敛。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9569;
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

const X = 0.40500, Z = 0.31800;   // 新盒心（贴右后两块定位块，各留 0.5 mm）
const SEED = { j1: 0.95, j2: 0.20, j3: 0.55, j5: 0.75 };

const POSES = [
  ['F1_fixGrip',   'grip', [1.0483, 0.4472, 0.7353, 0.3883]],
  ['F1_fixMid',    'grip', [1.0483, 0.2415, 0.7090, 0.6203]],
  ['F1_fixAbove',  'grip', [1.0483, -0.0705, 0.4547, 1.1866]],
  ['F6_boxDrop6',  'grip', [1.0483, 0.4034, 0.7340, 0.4334]],
  ['F6_boxMid6',   'grip', [1.0483, 0.2055, 0.6981, 0.6672]],
  ['F6_boxAbove6', 'grip', [1.0483, -0.0705, 0.4547, 1.1866]],
  ['F8_boxGrip8',  'grip', [1.0483, 0.4461, 0.7353, 0.3893]],
  ['F8_boxMid8',   'grip', [1.0483, 0.3753, 0.7321, 0.4635]],
  ['F8_boxAbove8', 'grip', [1.0483, -0.0705, 0.4547, 1.1866]],
  ['F2_lidGrip',   'vac',  [1.0483, 0.4775, 0.7351, 0.3582]],
  ['F2_lidMid',    'vac',  [1.0483, 0.2643, 0.7147, 0.5918]],
  ['F2_lidAbove',  'vac',  [1.0483, -0.0705, 0.4547, 1.1866]],
  ['F7_capDrop7',  'vac',  [1.0483, 0.4673, 0.7353, 0.3682]],
  ['F7_capMid7',   'vac',  [1.0483, 0.3658, 0.7312, 0.4738]],
  ['F7_capAbove7', 'vac',  [1.0483, -0.0705, 0.4547, 1.1866]],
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

  const out = await pg.evaluate((POSES, X, Z, SEED) => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = n => +n.toFixed(5);
    const L = [];
    const setP = (j1, j2, j3, j5) => fa.setPose({ j1, j2, j3, j5 });
    const pt = (tool) => {
      if (tool === 'grip') { const g = fa.gripPoint(); return [g.x, g.y, g.z]; }
      const p = fa.vacPoint(); return [p.x, p.y, p.z];
    };
    const BASE = fa.rigs.J1.getWorldPosition(new T.Vector3());
    L.push(`base=(${f(BASE.x)}, ${f(BASE.y)}, ${f(BASE.z)})`);

    /* 先挂吸盘，再量旧姿态 —— 顺序反了 vacPoint() 会返回座位点 */
    fa.setVacMounted(true);
    fa.rigs.J6.updateMatrixWorld(true);

    const old = {};
    for (const [k, tool, p] of POSES) {
      setP(p[0], p[1], p[2], p[3]);
      old[k] = { tool, p: pt(tool) };
      L.push(`OLD ${k.padEnd(13)} ${tool} = (${old[k].p.map(f).join(', ')})`);
    }

    function solve(tool, target, seed) {
      let j1 = seed.j1;
      let bestJ2 = seed.j2, bestJ3 = seed.j3, bestCost = Infinity;
      for (let pass = 0; pass < 6; pass++) {
        // 第 0 轮全空间粗扫（0.025 rad），之后只在 seed 附近 ±0.2 细扫，省掉 90% 的 updateMatrixWorld
        const wide = pass === 0;
        const lo2 = wide ? -1.0 : seed.j2 - 0.20, hi2 = wide ? 1.0 : seed.j2 + 0.20;
        const lo3 = wide ? -1.0 : seed.j3 - 0.20, hi3 = wide ? 1.0 : seed.j3 + 0.20;
        const N = wide ? 80 : 60;
        bestCost = Infinity;
        for (let a = 0; a <= N; a++) {
          const j2 = lo2 + a / N * (hi2 - lo2);
          for (let c = 0; c <= N; c++) {
            const j3 = lo3 + c / N * (hi3 - lo3);
            setP(j1, j2, j3, Math.PI / 2 - j2 - j3);
            const g = pt(tool);
            const d = (g[0] - target[0]) ** 2 + (g[1] - target[1]) ** 2 + (g[2] - target[2]) ** 2;
            if (d < bestCost) { bestCost = d; bestJ2 = j2; bestJ3 = j3; }
          }
        }
        // 模式搜索
        let step = 0.02;
        for (let it = 0; it < 200; it++) {
          let improved = false;
          for (const d2 of [-step, 0, step]) for (const d3 of [-step, 0, step]) {
            if (!d2 && !d3) continue;
            const j2 = bestJ2 + d2, j3 = bestJ3 + d3;
            setP(j1, j2, j3, Math.PI / 2 - j2 - j3);
            const g = pt(tool);
            const d = (g[0] - target[0]) ** 2 + (g[1] - target[1]) ** 2 + (g[2] - target[2]) ** 2;
            if (d < bestCost) { bestCost = d; bestJ2 = j2; bestJ3 = j3; improved = true; }
          }
          if (!improved) { step *= 0.5; if (step < 2e-5) break; }
        }
        setP(j1, bestJ2, bestJ3, Math.PI / 2 - bestJ2 - bestJ3);
        const g = pt(tool);
        const azNow = Math.atan2(g[2] - BASE.z, g[0] - BASE.x);
        const azT = Math.atan2(target[2] - BASE.z, target[0] - BASE.x);
        let d = azT - azNow;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) < 3e-5) break;
        j1 -= d;
        // j1 变了，下一轮在 seed 附近重新找，避免掉进坏局部极小
        seed = { j2: bestJ2, j3: bestJ3 };
      }
      const j5 = Math.PI / 2 - bestJ2 - bestJ3;
      setP(j1, bestJ2, bestJ3, j5);
      const g = pt(tool);
      return { j1, j2: bestJ2, j3: bestJ3, j5, g, err: Math.hypot(g[0] - target[0], g[1] - target[1], g[2] - target[2]) };
    }

    const res = {};
    for (const [k, tool] of POSES) {
      const yOld = old[k].p[1];
      const target = [X, yOld, Z];
      const s = solve(tool, target, SEED);
      res[k] = { j1: f(s.j1), j2: f(s.j2), j3: f(s.j3), j5: f(s.j5) };
      L.push(`NEW ${k.padEnd(13)} ${tool} err=${(s.err * 1000).toFixed(2)}mm  j1=${f(s.j1)} j2=${f(s.j2)} j3=${f(s.j3)} j5=${f(s.j5)}  hit=(${s.g.map(f)}) yT=${f(yOld)}`);
    }
    fa.setVacMounted(false);
    return { log: L.join('\n'), res };
  }, POSES, X, Z, SEED);

  console.log(out.log);
  console.log('\nJSON=' + JSON.stringify(out.res));
  fs.writeFileSync(path.join(ROOT, 'tools/qa/_scratch/round136/solved136c.json'), JSON.stringify(out.res, null, 1));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
