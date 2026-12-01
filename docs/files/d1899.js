/* 抬升姿态求解（第 123 轮）
 * ---------------------------------------------------------------------------
 * 目标：把所有「抬升 / 搬运」关键帧（*Above / *Up / *High / *Watch / *Wait）的腕部（J6 原点）
 *       统一抬到「台面上方 LIFT_MM」，与实拍一致；下降/夹取姿态一律不动。
 * 约束：
 *   · j1 不变 → 方位角不变（落点方位保持）
 *   · 腕部水平半径 r 不变 → 抬起是**纯竖直**动作，不会横着蹭到别的件
 *   · 工具轴保持竖直 → j5 = π/2 − j2 − j3（与既有姿态同一口径）
 * 用法：node tools/qa/solve_lift.js [LIFT_MM]
 * 产物：tools/qa/_docs_lift_solved.json
 */
const puppeteer = require('puppeteer-core');
const path = require('path');
const http = require('http');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png' };
const PORT = 9413;
const LIFT_MM = +(process.argv[2] || 440);        // 腕部离台面的目标高度（实拍量测 ~440~460 mm）
const TABLE_Y = 2.1202;                            // 台面顶（世界）
const MM_PER_UNIT = 419.1;                         // 由 J2→J3 = 447.9 mm 标定

/* 需要抬高的姿态：抬升/搬运/悬停；下降与夹取姿态不在名单里 */
const RAISE = /(Above|Up|High|Watch|Wait)\d*$/;

function parsePoses(src) {
  const out = [];
  const reBlock = /const (KF\d*) = \{([\s\S]*?)\n\};/g;
  let m;
  while ((m = reBlock.exec(src))) {
    const reLine = /^\s*(\w+):\s*\{\s*j1:\s*(-?[\d.]+),\s*j2:\s*(-?[\d.]+),\s*j3:\s*(-?[\d.]+),\s*j5:\s*(-?[\d.]+)\s*\}/gm;
    let n;
    while ((n = reLine.exec(m[2]))) {
      out.push({ table: m[1], name: n[1], j1: +n[2], j2: +n[3], j3: +n[4], j5: +n[5] });
    }
  }
  return out;
}

(async () => {
  const src = fs.readFileSync(path.join(ROOT, 'js/flowaction.js'), 'utf8');
  const poses = parsePoses(src);
  const todo = poses.filter(p => RAISE.test(p.name));
  const TARGET_Y = TABLE_Y + LIFT_MM / MM_PER_UNIT;
  console.log(`目标：腕部离台面 ${LIFT_MM} mm → J6 y = ${TARGET_Y.toFixed(4)}（世界）`);
  console.log(`待抬高姿态 ${todo.length} / 全部 ${poses.length}`);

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
  await pg.setViewport({ width: 900, height: 700 });
  pg.on('pageerror', e => console.log('[pageerror] ' + e.message));
  await pg.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await new Promise(r => setTimeout(r, 500));

  const solved = await pg.evaluate((todo, TARGET_Y, TABLE_Y) => {
    const THREE = window.__THREE, v = window.__twin, fa = v.flowAction;
    const XAX = new THREE.Vector3(1, 0, 0), YAX = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1);
    const rigs = fa.rigs;
    const p6 = new THREE.Vector3();

    /* 只更新腕部骨架这条链（updateWorldMatrix 回溯父级、不更新子级），一次约几微秒 */
    function fk(j1, j2, j3, j5) {
      rigs.J1.quaternion.setFromAxisAngle(YAX, j1);
      rigs.J2.quaternion.setFromAxisAngle(XAX, j2);
      rigs.J3.quaternion.setFromAxisAngle(XAX, j3);
      rigs.J5.quaternion.setFromAxisAngle(XAX, j5);
      rigs.J6.updateWorldMatrix(true, false);
      p6.setFromMatrixPosition(rigs.J6.matrixWorld);
      return p6;
    }

    // 肩点（J2 世界位置）用于算半径
    fk(0, 0, 0, Math.PI / 2);
    const S = rigs.J2.getWorldPosition(new THREE.Vector3());

    const out = [];
    for (const p of todo) {
      const cur = fk(p.j1, p.j2, p.j3, p.j5).clone();
      const r0 = Math.hypot(cur.x - S.x, cur.z - S.z);

      let best = null;
      // 粗网格：j2 0~1.45、j3 −1.2~1.45，取「半径对得上 且 高度最接近」的点
      const N2 = 110, N3 = 160;
      for (let a = 0; a <= N2; a++) {
        const j2 = -0.85 + a / N2 * 2.45;
        for (let b = 0; b <= N3; b++) {
          const j3 = -1.75 + b / N3 * 4.15;
          const pos = fk(p.j1, j2, j3, Math.PI / 2 - j2 - j3);
          const r = Math.hypot(pos.x - S.x, pos.z - S.z);
          const dr = Math.abs(r - r0) * 419.1;                  // mm
          const dy = Math.abs(pos.y - TARGET_Y) * 419.1;        // mm
          if (dr > 6) continue;                                 // 半径必须几乎不变
          // 连续优先：同等达标时选离原姿态最近的分支，避免肘部翻到另一侧
          const cost = dy + dr * 3 + (Math.abs(j2 - p.j2) + Math.abs(j3 - p.j3)) * 3;
          if (!best || cost < best.cost) best = { cost, j2, j3, dy, dr };
        }
      }
      if (!best) { out.push({ ...p, fail: '无解' }); continue; }

      // 局部精修：先扫 j2 再扫 j3，两步各收缩
      let { j2, j3 } = best;
      for (let step = 0.02; step > 1e-5; step *= 0.5) {
        let improved = true;
        while (improved) {
          improved = false;
          const cand = [
            [j2 + step, j3], [j2 - step, j3], [j2, j3 + step], [j2, j3 - step],
            [j2 + step, j3 - step], [j2 - step, j3 + step],
          ];
          let curCost = Math.abs(fk(p.j1, j2, j3, Math.PI / 2 - j2 - j3).y - TARGET_Y) * 419.1;
          for (const [a, b] of cand) {
            const pos = fk(p.j1, a, b, Math.PI / 2 - a - b);
            const r = Math.hypot(pos.x - S.x, pos.z - S.z);
            const dr = Math.abs(r - r0) * 419.1;
            if (dr > 3) continue;
            const c = Math.abs(pos.y - TARGET_Y) * 419.1 + dr * 3;
            if (c < curCost - 1e-6) { j2 = a; j3 = b; curCost = c; improved = true; }
          }
        }
      }

      const fin = fk(p.j1, j2, j3, Math.PI / 2 - j2 - j3).clone();
      out.push({
        table: p.table, name: p.name, j1: p.j1,
        old: { j2: p.j2, j3: p.j3, j5: p.j5 },
        j2: +j2.toFixed(4), j3: +j3.toFixed(4), j5: +(Math.PI / 2 - j2 - j3).toFixed(4),
        r: +(r0 * 419.1).toFixed(1),
        y: +fin.y.toFixed(4),
        lift: +((fin.y - TABLE_Y) * 419.1).toFixed(0),
        resid: +((fin.y - TARGET_Y) * 419.1).toFixed(2),
      });
    }
    return out;
  }, todo, TARGET_Y, TABLE_Y);

  let bad = 0;
  for (const s of solved) {
    if (s.fail) { console.log(`  ✗ ${s.name} 无解`); bad++; continue; }
    console.log(`  ${s.name.padEnd(13)} ${s.table.padEnd(5)} j2 ${s.old.j2.toFixed(3)}→${s.j2.toFixed(3)}  j3 ${s.old.j3.toFixed(3)}→${s.j3.toFixed(3)}  `
      + `r ${s.r} mm  顶 ${s.lift} mm  残差 ${s.resid} mm`);
    if (Math.abs(s.resid) > 1) bad++;
  }
  console.log(bad ? `⚠ ${bad} 个姿态未达标` : '✓ 全部姿态达标');

  fs.writeFileSync(path.join(__dirname, '_docs_lift_solved.json'),
    JSON.stringify({ lift_mm: LIFT_MM, table_y: TABLE_Y, target_y: TARGET_Y, poses: solved }, null, 1), 'utf8');

  // 还原现场
  await pg.evaluate(() => window.__twin.flowAction.applyRest());
  await browser.close();
  server.close();
})().catch(e => { console.error('失败：' + e.message); process.exit(1); });
