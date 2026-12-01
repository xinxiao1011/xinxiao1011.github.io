// 流程六穿模检测
// ① 逐帧量四组关键间隙：件底/芯片底 vs 加热台盘面、台面01；爪头最低点 vs 盒口沿；件 vs 盒内壁
// ② 逐帧对「爪头/夹指 + 件 + 芯片」做静态场景 bbox 干涉扫描（只报 >0.6 mm 的）
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await new Promise(r => server.listen(9268, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9268/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = (n, d = 5) => (n == null ? 'null' : +n.toFixed(d));
    const mm = n => +(n * 1000).toFixed(2);
    const bb = o => new T.Box3().setFromObject(o);

    const HOT_TOP = 1.93655, TAB_TOP = 1.65026, BOX_RIM = 2.12691;
    const BOX = { x: 0.4165, z: 0.1233, half: 0.0489, floor: 2.02193 };
    const ASM = 0.0079, PART_H = 0.0573, HALF_XZ = 0.04414;

    /* ---------- 静态场景候选（一次缓存 bbox） ---------- */
    const region = new T.Box3(new T.Vector3(-1.0, 1.55, -0.60), new T.Vector3(1.10, 2.60, 1.10));
    const statics = [];
    const skipAnc = o => {
      let p = o;
      while (p) {
        if (/^RIG_J/.test(p.name || '')) return true;
        if (/^FLOW_/.test(p.name || '')) return true;
        p = p.parent;
      }
      return false;
    };
    v.scene.updateMatrixWorld(true);
    v.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      if (/^BATCH_/.test(o.name || '')) return;      // 合批载体（bbox 无意义）
      if (skipAnc(o)) return;
      const bx = bb(o);
      if (!bx.intersectsBox(region)) return;
      // 只收「小件」：大平台/机架的 bbox 是空的包壳（盒子、角铁），拿 bbox 判干涉必然误报，
      // 它们交给「关键间隙」那几项逐帧量。小件（传感器、支架、挡块、盒壁、线缆）才是真正会挂住爪子的。
      const sz = bx.getSize(new T.Vector3());
      if (Math.max(sz.x, sz.y, sz.z) > 0.35) return;
      statics.push({ name: o.name || o.type, bx });
    });
    L.push(`静态候选 ${statics.length} 个（工作区内、单件 ≤0.35 m）`);

    const FINGERS = ['补_夹爪_爪头-1', '补_夹爪_爪头1', '补_夹爪_指-1', '补_夹爪_指1'];

    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && fa.stage < 5 && g < 60000) { fa.update(0.02); g++; }
    L.push(`进入流程六 elapsed=${f(fa.elapsed, 2)}s`);

    const worst = { hot: 9, tab: 9, rim: 9, wallL: 9, wallR: 9, wallF: 9, wallB: 9, slot: 9, boxFloor: 9 };
    const badHits = new Map();      // key → {n, depth, seg, t}
    let frames = 0, hits = 0;
    const trace = [];

    while (fa.active && fa.stage === 5 && g < 90000) {
      fa.update(0.02); g++;
      frames++;
      if (frames % 3) continue;                        // 每 3 帧查一次
      v.scene.updateMatrixWorld(true);

      const P = fa.heat.position;
      const partMinY = P.y, partMaxY = P.y + PART_H;
      const chipMinY = P.y - ASM;
      const seg = fa.seg;

      // —— 关键间隙（只在对应区域统计）
      const nearHot = Math.abs(P.x - (-0.52794)) < 0.02 && Math.abs(P.z - 0.41249) < 0.02;
      const nearTab = Math.abs(P.x - (-0.24000)) < 0.02 && Math.abs(P.z - 0.35230) < 0.02;  // 加热台 +X 面（三点）正前方
      const nearBox = Math.abs(P.x - BOX.x) < 0.02 && Math.abs(P.z - BOX.z) < 0.02;
      if (nearHot) worst.hot = Math.min(worst.hot, chipMinY - HOT_TOP);
      if (nearTab) worst.tab = Math.min(worst.tab, chipMinY - TAB_TOP);
      // 盒子相关的三项只在「件已经在盒口以下 / 爪头正往盒口下」时才有意义，
      // 否则搬运途中的投影会给出假报警（件从盒子上方飞过时 x/z 当然对不齐）。
      const inMouth = partMinY < BOX_RIM - 0.001;
      if (nearBox && inMouth) {
        worst.boxFloor = Math.min(worst.boxFloor, chipMinY - BOX.floor);
        const wl = (P.x - HALF_XZ) - (BOX.x - BOX.half);
        if (wl < worst.wallL) { worst.wallL = wl; worst.wallAt = `seg=${seg} t=${f(fa.elapsed,2)} 件=(${f(P.x)},${f(P.y)},${f(P.z)})`; }
        worst.wallR = Math.min(worst.wallR, (BOX.x + BOX.half) - (P.x + HALF_XZ));
        worst.wallF = Math.min(worst.wallF, (P.z - HALF_XZ) - (BOX.z - BOX.half));
        worst.wallB = Math.min(worst.wallB, (BOX.z + BOX.half) - (P.z + HALF_XZ));
      }
      if (nearBox && seg >= 23 && seg <= 25) {
        // 可见夹爪（替身 FLOW_TOOL）最低点 vs 盒口沿 —— 只有在压到盒口这一段才有意义
        if (fa.tool.visible && fa.toolHeld) worst.rim = Math.min(worst.rim, bb(fa.tool).min.y - BOX_RIM);
      }
      // 夹住件时：两爪内距 vs 件宽（负值 = 爪啃进件体）
      if (fa.held6 && fa.tool.visible) {
        const jP = v.scene.getObjectByName('FLOW_TOOL_JAWP'), jN = v.scene.getObjectByName('FLOW_TOOL_JAWN');
        if (jP && jN) {
          const gap = bb(jP).min.x - bb(jN).max.x;
          worst.slot = Math.min(worst.slot, gap);
        }
      }

      // —— 干涉扫描
      const boxes = [];
      for (const n of FINGERS) {
        const o = v.root.getObjectByName(n);
        if (o && o.visible) boxes.push({ tag: n, bx: bb(o) });
      }
      if (fa.tool.visible && fa.toolHeld) boxes.push({ tag: '替身夹爪', bx: bb(fa.tool) });
      if (fa.heat.visible && fa.heatSink && fa.heatSink.parent === fa.heat) boxes.push({ tag: '散热器', bx: bb(fa.heatSink) });
      if (fa.chip.visible && fa.stageChip && fa.stageChip.parent === fa.chip) boxes.push({ tag: '芯片', bx: bb(fa.stageChip) });

      for (const m of boxes) {
        for (const st of statics) {
          if (!m.bx.intersectsBox(st.bx)) continue;
          const ix = Math.min(m.bx.max.x, st.bx.max.x) - Math.max(m.bx.min.x, st.bx.min.x);
          const iy = Math.min(m.bx.max.y, st.bx.max.y) - Math.max(m.bx.min.y, st.bx.min.y);
          const iz = Math.min(m.bx.max.z, st.bx.max.z) - Math.max(m.bx.min.z, st.bx.min.z);
          if (ix <= 0 || iy <= 0 || iz <= 0) continue;
          const d = Math.min(ix, iy, iz);
          if (d < 0.0006) continue;
          hits++;
          const key = m.tag + ' × ' + st.name;
          const cur = badHits.get(key);
          const rec = { ix, iy, iz, seg, t: fa.elapsed, mb: m.bx, sb: st.bx };
          if (!cur) badHits.set(key, { n: 1, depth: d, best: rec });
          else { cur.n++; if (d > cur.depth) { cur.depth = d; cur.best = rec; } }
        }
      }
      if (frames % 150 === 3) trace.push(`t=${f(fa.elapsed, 1)} seg=${seg} 件底=${f(P.y)} 件x=${f(P.x)} 件z=${f(P.z)}`);
    }

    L.push(`流程六检查帧=${frames}（每 3 帧）  干涉帧次=${hits}`);
    L.push('');
    L.push('—— 关键间隙（负值=穿模） ——');
    L.push(`芯片底 − 加热台盘面 ${mm(worst.hot)} mm`);
    L.push(`芯片底 − 台面01     ${mm(worst.tab)} mm`);
    L.push(`芯片底 − 盒内底     ${mm(worst.boxFloor)} mm`);
    L.push(`爪底最低 − 盒口沿   ${mm(worst.rim)} mm`);
    L.push(`件 − 盒内壁（左/右/前/后）${mm(worst.wallL)} / ${mm(worst.wallR)} / ${mm(worst.wallF)} / ${mm(worst.wallB)} mm`);
    L.push(`  左壁最差帧：${worst.wallAt || '-'}`);
    L.push(`夹住件时 两爪内距      ${mm(worst.slot)} mm（件宽 88.28）`);
    L.push('');
    L.push('—— bbox 干涉（>0.6 mm） ——');
    if (!badHits.size) L.push('无');
    let i2 = 0;
    for (const [k, d] of [...badHits.entries()].sort((a, b) => b[1].depth - a[1].depth)) {
      const r = d.best;
      L.push(`  ${k}  最深 ${mm(d.depth)} mm  帧次=${d.n}  首次 seg=${r.seg} t=${f(r.t, 1)}s`);
      L.push(`      重叠 x=${mm(r.ix)} y=${mm(r.iy)} z=${mm(r.iz)} mm`);
      L.push(`      动件 bbox y ${f(r.mb.min.y)}~${f(r.mb.max.y)}  静件 bbox x ${f(r.sb.min.x)}~${f(r.sb.max.x)} y ${f(r.sb.min.y)}~${f(r.sb.max.y)} z ${f(r.sb.min.z)}~${f(r.sb.max.z)}`);
      if (++i2 > 12) { L.push('  …'); break; }
    }
    L.push('');
    trace.forEach(t => L.push('  ' + t));
    return L.join('\n');
  });

  console.log(out);
  if (errs.length) console.log('\nERR ' + errs.slice(0, 6).join('\n'));
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
