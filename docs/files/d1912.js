/**
 * 第 136 轮：固定台落点改到「右后定位角」后，重解流程一的三个姿态。
 *   目标盒心 = (0.4050, 2.0685, 0.3180)，盒底 2.0100
 *   夹持时 gripPoint 在盒心上方 GRIP_DROP = 0.062 → (0.4050, 2.1305, 0.3180)
 *   j1 保持 1.0483（爪口朝向不变，盒子的两个夹持面还是那两面）；
 *   j5 = π/2 − j2 − j3 保证工具轴竖直（与旧解同一约束）。
 */
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const PORT = 9561;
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
  await new Promise(r => setTimeout(r, 3000));

  const out = await pg.evaluate(() => {
    const T = window.__THREE, v = window.__twin, fa = v.flowAction;
    const f = n => +n.toFixed(5);
    const L = [];
    // 用 flowAction 自己的 setPose / gripPoint，口径与线上完全一致
    const gp = () => { const g = fa.gripPoint(); return [g.x, g.y, g.z]; };
    const setP = (j1, j2, j3, j5) => fa.setPose({ j1, j2, j3, j5 });

    const J1 = fa.rigs.J1.getWorldPosition(new T.Vector3());
    L.push(`J1 world = (${f(J1.x)}, ${f(J1.y)}, ${f(J1.z)})`);

    // 旧姿态实测
    const old = { j1: 1.0483, j2: 0.4472, j3: 0.7353, j5: 0.3883 };
    const oldAbove = { j1: 1.0483, j2: -0.0705, j3: 0.4547, j5: 1.1866 };
    setP(old.j1, old.j2, old.j3, old.j5); const gOld = gp();
    setP(oldAbove.j1, oldAbove.j2, oldAbove.j3, oldAbove.j5); const gAboveOld = gp();
    L.push(`old grip  = (${gOld.map(f)})`);
    L.push(`old above = (${gAboveOld.map(f)})  lift=${f(gAboveOld[1] - gOld[1])}`);

    // 新目标
    const TX = 0.4050, TY = 2.0685 + 0.062, TZ = 0.3180;
    const LIFT = gAboveOld[1] - gOld[1];
    const solve = (tx, ty, tz, label) => {
      let best = { cost: Infinity };
      for (let a = 0; a < 80; a++) {
        const j2 = -0.9 + a / 80 * 1.8;
        for (let c = 0; c < 80; c++) {
          const j3 = -0.9 + c / 80 * 1.8;
          setP(1.0483, j2, j3, Math.PI / 2 - j2 - j3);
          const g = gp();
          const d2 = (g[0] - tx) ** 2 + (g[1] - ty) ** 2 + (g[2] - tz) ** 2;
          if (d2 < best.cost) best = { cost: d2, j2, j3 };
        }
      }
      for (let it = 0; it < 4; it++) {
        const st = [0.04, 0.02, 0.008, 0.002][it];
        for (const d2 of [-st, 0, st]) for (const d3 of [-st, 0, st]) {
          const j2 = best.j2 + d2, j3 = best.j3 + d3;
          setP(1.0483, j2, j3, Math.PI / 2 - j2 - j3);
          const g = gp();
          const c2 = (g[0] - tx) ** 2 + (g[1] - ty) ** 2 + (g[2] - tz) ** 2;
          if (c2 < best.cost) best = { cost: c2, j2, j3 };
        }
      }
      const j5 = Math.PI / 2 - best.j2 - best.j3;
      setP(1.0483, best.j2, best.j3, j5);
      const g = gp();
      L.push(`${label}: err=${(Math.sqrt(best.cost) * 1000).toFixed(2)} mm  j1=1.04830 j2=${f(best.j2)} j3=${f(best.j3)} j5=${f(j5)}`);
      L.push(`   grip=(${g.map(f)})  target=(${f(tx)},${f(ty)},${f(tz)})`);
      return { j1: 1.0483, j2: best.j2, j3: best.j3, j5 };
    };

    const grip = solve(TX, TY, TZ, 'FIX_GRIP ');
    const above = solve(TX, TY + LIFT, TZ, 'FIX_ABOVE');
    const mid = solve(TX, TY + 0.09, TZ, 'FIX_MID  ');

    // 量一下新位置上盒子与定位块的实际间隙
    fa.box.position.set(TX, 2.0100 + 0.0585, TZ);
    const bb = new T.Box3().setFromObject(fa.box);
    L.push(`box bbox = (${f(bb.min.x)},${f(bb.min.y)},${f(bb.min.z)}) ~ (${f(bb.max.x)},${f(bb.max.y)},${f(bb.max.z)})`);
    return { log: L.join('\n'), grip, above, mid };
  });
  console.log(out.log);
  console.log('POSE_JSON=' + JSON.stringify({ grip: out.grip, above: out.above, mid: out.mid }));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
