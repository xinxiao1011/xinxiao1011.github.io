// 流程七穿模检测：吸盘 + 盒盖 逐帧 vs 静态场景；关键间隙（盖底/盒口、盖 vs 盒壁、吸盘 vs 盒口）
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
  await new Promise(r => server.listen(9306, r));
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const pg = await b.newPage(); await pg.setViewport({ width: 1200, height: 820 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('http://127.0.0.1:9306/index.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__twin && window.__twin.ready, { timeout: 120000 });
  await wait(1200);

  const out = await pg.evaluate(() => {
    const v = window.__twin, T = window.__THREE, fa = v.flowAction, L = [];
    const f = (n, d = 5) => (n == null ? 'null' : +n.toFixed(d));
    const mm = n => +(n * 1000).toFixed(2);
    const bb = o => new T.Box3().setFromObject(o);

    const BOX = { x: 0.4165, z: 0.1233, rim: 2.12691, outHalf: 0.0549, inHalf: 0.0489 };
    const LID = { half: 0.0543, th: 0.0191 };
    const SXX = 0.414, SZ = -0.122;          // 盖子台中间格
    const SEAT_TOP = 2.0100;   // 盖子台凸台顶面（盖底就落在这上面）

    /* ---------- 静态候选 ---------- */
    const region = new T.Box3(new T.Vector3(-0.80, 1.55, -0.40), new T.Vector3(0.80, 2.60, 1.20));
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
      if (/^BATCH_/.test(o.name || '')) return;
      if (skipAnc(o)) return;
      const bx = bb(o);
      if (!bx.intersectsBox(region)) return;
      const sz = bx.getSize(new T.Vector3());
      if (Math.max(sz.x, sz.y, sz.z) > 0.35) return;
      statics.push({ name: o.name || o.type, bx });
    });
    L.push(`静态候选 ${statics.length} 个`);

    fa.reset(); fa.trigger();
    let g = 0;
    while (fa.active && fa.stage < 6 && g < 80000) { fa.update(0.02); g++; }
    L.push(`进入流程七 elapsed=${f(fa.elapsed, 2)}s  stage=${fa.stage}`);

    const worst = { capRim: 9, capOff: -9, vacRim: 9, lidSeatTop: 9 };
    const badHits = new Map();
    let frames = 0, hits = 0;
    const trace = [];

    while (fa.active && fa.stage === 6 && g < 120000) {
      fa.update(0.02); g++;
      frames++;
      if (frames % 3) continue;
      v.scene.updateMatrixWorld(true);

      const LP = fa.lid.position;
      const V = fa.vacPoint();                    // 吸附面（挂载后才有意义）
      const seg = fa.seg;
      const lb = bb(fa.lid);
      const nearBox = Math.abs(LP.x - BOX.x) < 0.03 && Math.abs(LP.z - BOX.z) < 0.03;
      const overBox = Math.abs(LP.x - BOX.x) < 0.002 && Math.abs(LP.z - BOX.z) < 0.002;  // 真在盒正上方
      const nearSeat = Math.abs(LP.x - SXX) < 0.03 && Math.abs(LP.z - SZ) < 0.03;

      // ① 盖子接近盒口：盖底 − 盒口（只算「盖子在盒正上方且还没抬离」的帧）
      if (overBox && lb.min.y < BOX.rim + 0.30) worst.capRim = Math.min(worst.capRim, lb.min.y - BOX.rim);
      // ② 盖中心相对盒中心的水平偏移（盖比盒外廓每边小 0.6 mm，偏移必须 < 0.6 才不压盒壁）
      // 只在「盖底已经降到盒口附近（+5 mm 以内）」时统计 —— 更早的下降途中横向偏差没意义
      if (Math.abs(LP.z - BOX.z) < 0.10 && lb.min.y < BOX.rim + 0.005) {
        const dx = Math.abs((lb.min.x + lb.max.x) / 2 - BOX.x);
        const dz = Math.abs((lb.min.z + lb.max.z) / 2 - BOX.z);
        const off = Math.max(dx, dz);
        if (off > worst.capOff) { worst.capOff = off; worst.capOffAt = `seg=${seg} t=${f(fa.elapsed, 2)} 盖底=${f(lb.min.y, 4)}`; }
      }
      // ③ 吸盘本体最低点 vs 盒口（吸盘挂在法兰上、且已降到盒口附近时）
      if (fa.vac.parent && fa.heldLid && overBox && V.y < BOX.rim + 0.30) worst.vacRim = Math.min(worst.vacRim, V.y - BOX.rim);
      // ④ 吸盖子时：盖底 − 凸台顶（不能压进凸台）
      if (nearSeat && seg <= 6) worst.lidSeatTop = Math.min(worst.lidSeatTop, lb.min.y - SEAT_TOP);

      // 干涉扫描：吸盘 + 盖子
      const boxes = [];
      if (fa.lid.visible) boxes.push({ tag: '盒盖', bx: lb });
      if (fa.vac.parent) boxes.push({ tag: '吸盘', bx: bb(fa.vac) });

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
      if (frames % 120 === 3) trace.push(`t=${f(fa.elapsed, 1)} seg=${seg} 盖=(${f(LP.x, 3)},${f(LP.y, 4)},${f(LP.z, 3)}) 吸附面=${f(V.y, 4)} 盖底=${f(lb.min.y, 4)} heldLid=${fa.heldLid}`);
    }

    L.push(`流程七检查帧=${frames}（每 3 帧）  干涉帧次=${hits}`);
    L.push('');
    L.push('—— 关键间隙（负值=穿模） ——');
    L.push(`盖底 − 盒口沿        ${mm(worst.capRim)} mm`);
    L.push(`盖中心 vs 盒中心 最大偏移 ${mm(worst.capOff)} mm（盖比盒外廓每边小 0.6 mm，必须 < 0.6）  最差帧 ${worst.capOffAt || '-'}`);
    L.push(`吸盘底 − 盒口沿      ${mm(worst.vacRim)} mm`);
    L.push(`取盖时 盖底 − 凸台顶 ${mm(worst.lidSeatTop)} mm`);
    L.push('');
    L.push('—— bbox 干涉（>0.6 mm） ——');
    if (!badHits.size) L.push('无');
    let i2 = 0;
    for (const [k, d] of [...badHits.entries()].sort((a, c) => c[1].depth - a[1].depth)) {
      const r = d.best;
      L.push(`  ${k}  最深 ${mm(d.depth)} mm  帧次=${d.n}  首次 seg=${r.seg} t=${f(r.t, 1)}s`);
      L.push(`      重叠 x=${mm(r.ix)} y=${mm(r.iy)} z=${mm(r.iz)} mm`);
      L.push(`      动件 bbox x ${f(r.mb.min.x)}~${f(r.mb.max.x)} y ${f(r.mb.min.y)}~${f(r.mb.max.y)} z ${f(r.mb.min.z)}~${f(r.mb.max.z)}`);
      L.push(`      静件 bbox x ${f(r.sb.min.x)}~${f(r.sb.max.x)} y ${f(r.sb.min.y)}~${f(r.sb.max.y)} z ${f(r.sb.min.z)}~${f(r.sb.max.z)}`);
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
